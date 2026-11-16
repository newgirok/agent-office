// install.mjs·uninstall.mjs를 자식 프로세스로 띄워 확인한다 — 설계 §4.2.
//
// 중요: 이 테스트는 AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME을 **반드시**
// 임시 경로로 지정해서만 install.mjs·uninstall.mjs를 실행한다. 실제
// ~/.claude/settings.json·~/.agent-office/는 절대 건드리지 않는다
// (사용자 확인은 Task 9에서, 컨트롤러가 처리한다).
//
// "homedir·cwd를 --purge 대상으로 주면 거절되는지" 테스트는 **실제** 사용자 홈·
// 작업 폴더를 절대 자식 프로세스에 넘기지 않는다(리뷰 2회차 Important — 검사가
// 회귀하면 실제 홈 폴더가 지워질 수 있음). 대신 자식 프로세스의 `USERPROFILE`·
// `HOME`을 임시 폴더로 바꿔서 그 프로세스 안에서 `os.homedir()`가 임시 폴더를
// 보게 하고(`fakeHomedirEnv` 참고 — PowerShell로 직접 확인한 동작), `cwd`도 spawn
// 옵션으로 임시 폴더를 넘긴다. 테스트 파일 전체에 실제 `homedir()`·실제 cwd·저장소
// 경로를 `--purge` 대상(`AGENT_OFFICE_HOME`)으로 쓰는 곳이 없다.

import { afterEach, describe, expect, it, vi } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const INSTALL_PATH = fileURLToPath(new URL("./install.mjs", import.meta.url));
const UNINSTALL_PATH = fileURLToPath(
  new URL("./uninstall.mjs", import.meta.url),
);
const HOOK_SCRIPT_SOURCE_PATH = fileURLToPath(
  new URL("./agent-office-hook.mjs", import.meta.url),
);
const HOOK_SETTINGS_URL = pathToFileURL(
  fileURLToPath(new URL("./hook-settings.mjs", import.meta.url)),
).href;

// 이 파일은 install.mjs·uninstall.mjs를 자식 프로세스로 띄워 파일시스템을 직접
// 건드리는 테스트가 많아(스폰·실제 디스크 I/O) 기본 테스트 시간 제한(5000ms)에
// 가까운 것들이 여럿 있다. `pnpm turbo run ... --force`(기본 동시성)로 다른
// 패키지와 동시에 돌리면 OS 스케줄링 부하로 이 I/O 자체가 느려져, 단독 실행에선
// 멀쩡한 테스트가 시간 제한에 걸린다 — 실패 사례: "canPurgeHome: 드라이브
// 루트·homedir·settings 폴더·cwd(또는 그 상위)는 거절" 8180ms(상한 5000ms, 동시
// 검사 3회 모두 재현). 로직 버그가 아니라 부하 시 I/O 자체가 느려지는 것이라
// 파일 전체의 시간 제한을 넉넉하게 올린다(동작 코드는 건드리지 않음).
vi.setConfig({ testTimeout: 20000 });

const HOOK_EVENTS = [
  "SessionStart",
  "SessionEnd",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "PostToolUseFailure",
  "PermissionRequest",
  "Notification",
  "SubagentStart",
  "SubagentStop",
  "Stop",
  "StopFailure",
];

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

interface HookHandler {
  type: string;
  command?: string;
  args?: string[];
  async?: boolean;
  timeout?: number;
  url?: string;
  prompt?: string;
}

interface HookGroup {
  matcher?: string;
  hooks: HookHandler[];
}

interface SettingsFile {
  language?: string;
  disableAllHooks?: boolean;
  hooks?: Record<string, unknown>;
  [key: string]: unknown;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function readSettings(path: string): SettingsFile {
  return readJson<SettingsFile>(path);
}

/** 이벤트의 핸들러 묶음 배열을 돌려준다(없으면 테스트 실패로 던진다). */
function groupsFor(settings: SettingsFile, event: string): HookGroup[] {
  const groups = settings.hooks?.[event];
  if (!Array.isArray(groups)) {
    throw new Error(`settings.hooks.${event}가 배열이 아닙니다`);
  }
  return groups as HookGroup[];
}

// F11: 실수로 실제 사용자 설정(~/.claude/settings.json)·실제 홈 폴더
// (~/.agent-office/)를 건드리는 테스트를 구조적으로 막는다 — 이 두
// 환경 변수가 없으면 install.mjs·uninstall.mjs는 실제 경로를 쓴다.
function assertHasIsolationEnv(env: Record<string, string | undefined>): void {
  if (!env.AGENT_OFFICE_CLAUDE_SETTINGS || !env.AGENT_OFFICE_HOME) {
    throw new Error(
      "runCli에 AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME이 없습니다 — " +
        "실제 사용자 설정·홈 폴더를 건드릴 수 있어 거절합니다.",
    );
  }
}

function runCli(
  scriptPath: string,
  args: string[],
  env: Record<string, string | undefined>,
  stdin?: string,
  options?: { cwd?: string },
): Promise<CliResult> {
  assertHasIsolationEnv(env);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      env: { ...process.env, ...env },
      cwd: options?.cwd,
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        code,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
    if (stdin !== undefined) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}

/** stdin을 아무것도 안 쓰고 바로 끝낸다(EOF) — "질문 중 입력이 끝남"을 흉내낸다. */
function runCliWithEofStdin(
  scriptPath: string,
  args: string[],
  env: Record<string, string | undefined>,
): Promise<CliResult> {
  return runCli(scriptPath, args, env, "");
}

/**
 * 자식 프로세스 안에서 `os.homedir()`가 `fakeHome`을 보게 하는 env 조각(실제
 * 사용자 홈 폴더는 절대 쓰지 않는다 — PowerShell로 직접 확인: `USERPROFILE`을
 * 바꾸면 Windows의 `os.homedir()`가 그 값을 그대로 돌려준다). `HOME`도 같이 바꿔
 * 두면 POSIX 쪽 폴백도 안전하다.
 */
function fakeHomedirEnv(fakeHome: string): Record<string, string> {
  return { USERPROFILE: fakeHome, HOME: fakeHome };
}

/** `hook-settings.mjs`의 내보낸 함수를 자식 프로세스에서 불러 결과만 받는다
 *  (`.ts`에서 `.mjs`를 정적으로 import하지 않기 위해). */
function callLib(fnName: string, args: unknown[]): unknown {
  const argsLiteral = args.map((a) => JSON.stringify(a)).join(", ");
  const script = `import * as lib from ${JSON.stringify(HOOK_SETTINGS_URL)};\nconst result = lib[${JSON.stringify(fnName)}](${argsLiteral});\nprocess.stdout.write(JSON.stringify(result === undefined ? null : result));`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`${fnName} 평가 실패: ${result.stderr}`);
  }
  return JSON.parse(result.stdout);
}

function canPurgeHome(
  home: string,
  context: { homeDir?: string; settingsDir?: string; cwd?: string },
): boolean {
  return callLib("canPurgeHome", [home, context]) as boolean;
}

/**
 * Windows의 8.3 "짧은 이름"(`LONGFO~1`)을 PowerShell의 `Scripting.FileSystemObject`로
 * 구해 본다. 그 볼륨에서 짧은 이름 생성이 꺼져 있으면(흔한 설정) 긴 이름이 그대로
 * 나오므로 그 경우 `null`을 돌려준다 — 호출하는 쪽에서 "가능하면 실제로, 안 되면
 * 실제 경로 함수 단위 테스트로" 갈라 쓴다.
 */
function getWindowsShortPath(longPath: string): string | null {
  if (process.platform !== "win32") {
    return null;
  }
  const escaped = longPath.replace(/'/g, "''");
  const result = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${escaped}').ShortPath`,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    return null;
  }
  const shortPath = result.stdout.trim();
  if (!shortPath || shortPath.toLowerCase() === longPath.toLowerCase()) {
    return null; // 짧은 이름이 따로 없음(8dot3 생성이 꺼진 볼륨 등)
  }
  return shortPath;
}

const KOREAN_GUARD_FIXTURE: SettingsFile = {
  language: "korean",
  hooks: {
    UserPromptSubmit: [
      {
        hooks: [
          {
            type: "command",
            command: "node",
            args: ["C:/Users/u/.claude/hooks/korean-guard.mjs", "--remind"],
            timeout: 5,
          },
        ],
      },
    ],
    Stop: [
      {
        hooks: [
          {
            type: "command",
            command: "node",
            args: ["C:/Users/u/.claude/hooks/korean-guard.mjs"],
            timeout: 10,
          },
        ],
      },
    ],
  },
};

describe("install.mjs / uninstall.mjs", () => {
  const dirs: string[] = [];

  function makeTempHome(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-install-home-"));
    dirs.push(dir);
    return dir;
  }

  function makeTempSettingsDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-install-settings-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // F11: 실수로 AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME 없이 install.mjs·
  // uninstall.mjs를 돌리면(그러면 실제 사용자 설정·홈 폴더를 건드린다) runCli가
  // 구조적으로 막는다.
  it("F11: runCli는 AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME이 없으면 던진다", () => {
    expect(() => runCli(INSTALL_PATH, ["--yes"], {})).toThrow(
      "AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME",
    );
    expect(() =>
      runCli(INSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_HOME: makeTempHome(),
        // AGENT_OFFICE_CLAUDE_SETTINGS 없음
      }),
    ).toThrow("AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME");
    expect(() =>
      runCli(INSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_CLAUDE_SETTINGS: join(
          makeTempSettingsDir(),
          "settings.json",
        ),
        // AGENT_OFFICE_HOME 없음
      }),
    ).toThrow("AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME");
  });

  it("settings 없음 → 생성, 12개 이벤트에 핸들러 1개씩, command가 process.execPath", async () => {
    const home = makeTempHome();
    const settingsPath = join(makeTempSettingsDir(), "settings.json");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });

    expect(result.code).toBe(0);
    expect(existsSync(settingsPath)).toBe(true);

    const raw = readFileSync(settingsPath, "utf8");
    expect(raw.charCodeAt(0)).not.toBe(0xfeff);
    expect(raw.endsWith("\n")).toBe(true);
    expect(raw.includes('"hooks": {\n    "SessionStart"')).toBe(true); // 2칸 들여쓰기

    const settings = readSettings(settingsPath);
    const expectedArgsPath = `${home.replace(/\\/g, "/")}/hook.mjs`;
    for (const event of HOOK_EVENTS) {
      const groups = groupsFor(settings, event);
      expect(groups).toHaveLength(1);
      const handler = groups[0]?.hooks[0];
      expect(handler?.type).toBe("command");
      expect(handler?.command).toBe(process.execPath);
      expect(handler?.async).toBe(true);
      expect(handler?.args).toHaveLength(1);
      expect(handler?.args?.[0]?.toLowerCase()).toBe(
        expectedArgsPath.toLowerCase(),
      );
    }
  });

  // F9: 확인 화면에 settings.json뿐 아니라 홈 폴더(실제 경로) 쪽에 만들거나
  // 덮어쓸 파일도 보여준다.
  it("F9: 확인 화면에 홈 폴더 쪽 변경(실제 경로·token·server.json·hook.mjs·.agent-office-home)도 나온다", async () => {
    const home = makeTempHome();
    const settingsPath = join(makeTempSettingsDir(), "settings.json");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain(home);
    expect(result.stdout).toContain("token");
    expect(result.stdout).toContain("server.json");
    expect(result.stdout).toContain("hook.mjs");
    expect(result.stdout).toContain(".agent-office-home");
  });

  it("기존 korean-guard hook이 그대로 남고, 우리 핸들러는 묶음으로 추가된다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    writeFileSync(
      settingsPath,
      JSON.stringify(KOREAN_GUARD_FIXTURE, null, 2),
      "utf8",
    );

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const settings = readSettings(settingsPath);
    expect(settings.language).toBe("korean");

    const originalUserPromptSubmit = groupsFor(
      KOREAN_GUARD_FIXTURE,
      "UserPromptSubmit",
    )[0];
    const originalStop = groupsFor(KOREAN_GUARD_FIXTURE, "Stop")[0];

    const userPromptSubmitGroups = groupsFor(settings, "UserPromptSubmit");
    const stopGroups = groupsFor(settings, "Stop");
    expect(userPromptSubmitGroups).toHaveLength(2);
    expect(userPromptSubmitGroups).toContainEqual(originalUserPromptSubmit);
    expect(stopGroups).toHaveLength(2);
    expect(stopGroups).toContainEqual(originalStop);

    for (const event of HOOK_EVENTS) {
      if (event === "UserPromptSubmit" || event === "Stop") continue;
      expect(groupsFor(settings, event)).toHaveLength(1);
    }
  });

  it("두 번 설치해도 우리 핸들러는 중복되지 않는다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    writeFileSync(
      settingsPath,
      JSON.stringify(KOREAN_GUARD_FIXTURE, null, 2),
      "utf8",
    );

    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };
    const first = await runCli(INSTALL_PATH, ["--yes"], env);
    const second = await runCli(INSTALL_PATH, ["--yes"], env);
    expect(first.code).toBe(0);
    expect(second.code).toBe(0);

    const settings = readSettings(settingsPath);
    expect(groupsFor(settings, "UserPromptSubmit")).toHaveLength(2);
    expect(groupsFor(settings, "Stop")).toHaveLength(2);
    for (const event of HOOK_EVENTS) {
      if (event === "UserPromptSubmit" || event === "Stop") continue;
      expect(groupsFor(settings, event)).toHaveLength(1);
    }
  });

  it("홈 경로 대소문자·\\만 다른 기존 항목도 같은 것으로 보고 교체한다(중복 없음)", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    const mismatchedPath = `${home.toUpperCase().replace(/\//g, "\\")}\\HOOK.MJS`;
    const fixture: SettingsFile = {
      hooks: {
        PreToolUse: [
          {
            hooks: [
              {
                type: "command",
                command: "node",
                args: [mismatchedPath],
                async: true,
              },
            ],
          },
        ],
      },
    };
    writeFileSync(settingsPath, JSON.stringify(fixture, null, 2), "utf8");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const settings = readSettings(settingsPath);
    const preToolUseGroups = groupsFor(settings, "PreToolUse");
    expect(preToolUseGroups).toHaveLength(1);
    expect(preToolUseGroups[0]?.hooks).toHaveLength(1);
    expect(preToolUseGroups[0]?.hooks[0]?.command).toBe(process.execPath);
  });

  it("command가 바뀐(node 위치 변경) 재설치는 중복 대신 교체한다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const hookPath = `${home.replace(/\\/g, "/")}/hook.mjs`;
    const fixture: SettingsFile = {
      hooks: {
        Notification: [
          {
            hooks: [
              {
                type: "command",
                command: "node",
                args: [hookPath],
                async: true,
              },
            ],
          },
        ],
      },
    };
    writeFileSync(settingsPath, JSON.stringify(fixture, null, 2), "utf8");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const settings = readSettings(settingsPath);
    const notificationGroups = groupsFor(settings, "Notification");
    expect(notificationGroups).toHaveLength(1);
    expect(notificationGroups[0]?.hooks).toHaveLength(1);
    expect(notificationGroups[0]?.hooks[0]?.command).toBe(process.execPath);
  });

  it("settings.json 파싱 실패 → 종료 코드 1, 파일 바이트 그대로, 홈 폴더도 안 만든다", async () => {
    const home = makeTempHome();
    rmSync(home, { recursive: true, force: true }); // 설치기가 만들기 전엔 없어야 함
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const brokenContent = "{ this is not json";
    writeFileSync(settingsPath, brokenContent, "utf8");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });

    expect(result.code).toBe(1);
    expect(readFileSync(settingsPath, "utf8")).toBe(brokenContent);
    expect(existsSync(home)).toBe(false);
  });

  it("BOM 있는 settings.json도 읽어 설치하고, 쓰는 파일은 BOM이 없다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    writeFileSync(settingsPath, "\uFEFF{}", "utf8");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const buffer = readFileSync(settingsPath);
    expect(buffer[0]).not.toBe(0xef);
    const settings = readSettings(settingsPath);
    expect(groupsFor(settings, "SessionStart")).toHaveLength(1);
  });

  it("토큰이 이미 있으면 그대로, 없으면 43자 base64url로 만든다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };

    const first = await runCli(INSTALL_PATH, ["--yes"], env);
    expect(first.code).toBe(0);
    const token = readFileSync(join(home, "token"), "utf8");
    expect(token).toHaveLength(43);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const second = await runCli(INSTALL_PATH, ["--yes"], env);
    expect(second.code).toBe(0);
    const tokenAfterReinstall = readFileSync(join(home, "token"), "utf8");
    expect(tokenAfterReinstall).toBe(token);
  });

  it("--yes 없이 stdin에 n을 주면 설치하지 않고 파일·홈 폴더가 그대로다", async () => {
    const home = makeTempHome();
    rmSync(home, { recursive: true, force: true });
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const original = JSON.stringify({ language: "korean" }, null, 2) + "\n";
    writeFileSync(settingsPath, original, "utf8");

    const result = await runCli(
      INSTALL_PATH,
      [],
      {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      },
      "n\n",
    );

    expect(result.code).toBe(0);
    expect(readFileSync(settingsPath, "utf8")).toBe(original);
    expect(existsSync(home)).toBe(false);
  });

  it("질문 중 stdin이 EOF로 끝나면 취소로 보고 설치하지 않는다(M3)", async () => {
    const home = makeTempHome();
    rmSync(home, { recursive: true, force: true });
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const original = JSON.stringify({ language: "korean" }, null, 2) + "\n";
    writeFileSync(settingsPath, original, "utf8");

    const result = await runCliWithEofStdin(INSTALL_PATH, [], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("취소");
    expect(readFileSync(settingsPath, "utf8")).toBe(original);
    expect(existsSync(home)).toBe(false);
  });

  /**
   * F8용: 자식이 확인 질문("계속할까요?")을 stdout에 낼 때까지 기다린 뒤에만
   * `action`(settings.json을 바꾸는 등)을 하고 "y\n"을 보낸다 — 그래야 "자식이
   * settings.json을 처음 읽은 뒤"에만 파일이 바뀌는 순서가 보장된다(그 전에
   * 바꾸면 자식의 "처음 읽은 바이트" 자체가 바뀐 내용이 되어 경합이 재현되지 않는다).
   */
  function runCliRaceAfterPrompt(
    scriptPath: string,
    env: Record<string, string | undefined>,
    action: () => void,
  ): Promise<CliResult> {
    assertHasIsolationEnv(env);
    return new Promise((resolvePromise, reject) => {
      const child = spawn(process.execPath, [scriptPath], {
        env: { ...process.env, ...env },
      });
      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      let answered = false;
      child.stdout.on("data", (chunk: Buffer) => {
        stdoutChunks.push(chunk);
        if (!answered && Buffer.concat(stdoutChunks).includes("계속할까요")) {
          answered = true;
          action();
          child.stdin.write("y\n");
          child.stdin.end();
        }
      });
      child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
      child.on("error", reject);
      child.on("close", (code) => {
        resolvePromise({
          code,
          stdout: Buffer.concat(stdoutChunks).toString("utf8"),
          stderr: Buffer.concat(stderrChunks).toString("utf8"),
        });
      });
    });
  }

  // F8: 사용자가 "y"를 입력하기를 기다리는 동안(확인 질문이 뜬 뒤) 다른 프로세스가
  // settings.json을 바꾸면, 그 변경을 덮어쓰지 않고 쓰기 직전에 다시 확인해 중단해야
  // 한다.
  it("F8(install): 확인을 기다리는 동안 settings.json이 바뀌면 쓰지 않고 안내 뒤 종료 1", async () => {
    const home = makeTempHome();
    rmSync(home, { recursive: true, force: true }); // 홈 폴더는 아직 안 만든다.
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const original = JSON.stringify({ language: "korean" }, null, 2) + "\n";
    writeFileSync(settingsPath, original, "utf8");

    const changedByOther =
      JSON.stringify({ language: "korean", disableAllHooks: true }, null, 2) +
      "\n";

    const result = await runCliRaceAfterPrompt(
      INSTALL_PATH,
      {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      },
      () => writeFileSync(settingsPath, changedByOther, "utf8"),
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "확인하는 동안 settings.json이 바뀌었습니다",
    );
    // 쓰지 않았다 — 다른 프로세스가 바꾼 내용 그대로 남는다.
    expect(readFileSync(settingsPath, "utf8")).toBe(changedByOther);
  });

  // Task 7: 확인을 기다리는 동안 settings.json이 바뀌어 설치가 멈추면, 홈 폴더
  // 쪽(token·server.json·hook.mjs·.agent-office-home)도 전혀 만들지 않아야 한다
  // (재확인 뒤로 `prepareHomeFiles`를 옮겨야 함 — 그 전에는 재확인보다 먼저 홈
  // 폴더를 만들어 버려서 "설정만 안 바뀌고 홈 폴더는 이미 생김" 상태가 됐었다).
  it("F8(install) 레이스로 멈추면 홈 폴더에 아무 파일도 생기지 않는다", async () => {
    const home = makeTempHome();
    rmSync(home, { recursive: true, force: true }); // 홈 폴더는 아직 안 만든다.
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const original = JSON.stringify({ language: "korean" }, null, 2) + "\n";
    writeFileSync(settingsPath, original, "utf8");

    const changedByOther =
      JSON.stringify({ language: "korean", disableAllHooks: true }, null, 2) +
      "\n";

    const result = await runCliRaceAfterPrompt(
      INSTALL_PATH,
      {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      },
      () => writeFileSync(settingsPath, changedByOther, "utf8"),
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "확인하는 동안 settings.json이 바뀌었습니다",
    );
    expect(existsSync(home)).toBe(false);
    expect(existsSync(join(home, "token"))).toBe(false);
    expect(existsSync(join(home, "server.json"))).toBe(false);
    expect(existsSync(join(home, "hook.mjs"))).toBe(false);
    expect(existsSync(join(home, ".agent-office-home"))).toBe(false);
  });

  it("F8(uninstall): 확인을 기다리는 동안 settings.json이 바뀌면 쓰지 않고 안내 뒤 종료 1", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    writeFileSync(
      settingsPath,
      JSON.stringify(KOREAN_GUARD_FIXTURE, null, 2),
      "utf8",
    );

    const installResult = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(installResult.code).toBe(0);
    const installedContent = readFileSync(settingsPath, "utf8");
    const changedByOther = installedContent.replace(
      '"language": "korean"',
      '"language": "korean-changed"',
    );
    expect(changedByOther).not.toBe(installedContent);

    const result = await runCliRaceAfterPrompt(
      UNINSTALL_PATH,
      {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      },
      () => writeFileSync(settingsPath, changedByOther, "utf8"),
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "확인하는 동안 settings.json이 바뀌었습니다",
    );
    expect(readFileSync(settingsPath, "utf8")).toBe(changedByOther);
  });

  it("제거하면 깊은 비교로 원래 settings와 같아진다(빈 묶음·이벤트 키 정리)", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    writeFileSync(
      settingsPath,
      JSON.stringify(KOREAN_GUARD_FIXTURE, null, 2),
      "utf8",
    );

    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };
    const installResult = await runCli(INSTALL_PATH, ["--yes"], env);
    expect(installResult.code).toBe(0);

    const uninstallResult = await runCli(UNINSTALL_PATH, ["--yes"], env);
    expect(uninstallResult.code).toBe(0);

    const settings = readSettings(settingsPath);
    expect(settings).toEqual(KOREAN_GUARD_FIXTURE);
  });

  it("--purge로 제거하면 홈 폴더가 없어진다(우리 파일만 있을 때)", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };

    const installResult = await runCli(INSTALL_PATH, ["--yes"], env);
    expect(installResult.code).toBe(0);
    expect(existsSync(home)).toBe(true);

    const uninstallResult = await runCli(
      UNINSTALL_PATH,
      ["--yes", "--purge"],
      env,
    );
    expect(uninstallResult.code).toBe(0);
    expect(existsSync(home)).toBe(false);
  });
});

describe("리뷰 수정(1회차) — 사용자 데이터 보호", () => {
  const dirs: string[] = [];

  function makeTempHome(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-review-home-"));
    dirs.push(dir);
    return dir;
  }

  function makeTempSettingsDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-review-settings-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // --- Important 1: --purge는 아는 파일만 지운다 ------------------------------

  it("canPurgeHome: 드라이브 루트·homedir·settings 폴더·cwd(또는 그 상위)는 거절", () => {
    expect(canPurgeHome("/some/random/deep/dir", {})).toBe(true);
    expect(
      canPurgeHome("/Users/me/.agent-office", {
        homeDir: "/Users/me",
      }),
    ).toBe(true);
    // homedir 자체
    expect(canPurgeHome("/Users/me", { homeDir: "/Users/me" })).toBe(false);
    // homedir의 상위 폴더(더 위) — 지우면 homedir까지 날아감
    expect(canPurgeHome("/Users", { homeDir: "/Users/me" })).toBe(false);
    // settings 폴더 자체
    expect(canPurgeHome("/x/.claude", { settingsDir: "/x/.claude" })).toBe(
      false,
    );
    // cwd 자체
    expect(canPurgeHome("/project", { cwd: "/project" })).toBe(false);
    // cwd의 하위 폴더(home이 cwd보다 더 안쪽)는 안전 — cwd 자체를 지우지 않음
    expect(canPurgeHome("/project/.tmp-home", { cwd: "/project" })).toBe(true);
  });

  it("canPurgeHome: Windows 8.3 짧은 이름으로 cwd를 가리켜도 같은 폴더로 보고 거절한다", () => {
    const longPath = makeTempHome();
    const shortPath = getWindowsShortPath(longPath);
    if (shortPath !== null) {
      // 이 볼륨은 8.3 짧은 이름을 만든다 — 실제 재현: 짧은 이름으로 준 home이
      // 실제로는 cwd와 같은 폴더를 가리키므로 거절돼야 한다(문자열만 비교하면
      // 다른 폴더로 보여 통과해 버린다 — 리뷰 2회차에서 고친 부분).
      expect(canPurgeHome(shortPath, { cwd: longPath })).toBe(false);
    } else {
      // 이 볼륨·환경에서는 짧은 이름이 생성되지 않는다 — "실제 경로 함수"
      // (`toComparablePath`) 자체를 직접 검사한다(컨트롤러 결정의 대체안).
      const resolved = callLib("toComparablePath", [longPath]) as string;
      expect(resolved.toLowerCase()).toBe(longPath.toLowerCase());
    }
  });

  it("--purge: 홈 폴더가 (가짜) homedir·cwd·settings 폴더와 같으면 거절하고 아무것도 지우지 않는다", async () => {
    // 실제 사용자 홈 폴더·실제 cwd는 절대 쓰지 않는다 — 전부 임시 폴더로 흉내낸다.
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    const fakeHomedir = makeTempHome();
    const homedirResult = await runCli(UNINSTALL_PATH, ["--yes", "--purge"], {
      AGENT_OFFICE_HOME: fakeHomedir,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      ...fakeHomedirEnv(fakeHomedir),
    });
    expect(homedirResult.code).toBe(1);
    expect(homedirResult.stderr).toContain("거절");
    expect(existsSync(fakeHomedir)).toBe(true); // 아무것도 안 지워짐

    const fakeCwd = makeTempHome();
    const cwdResult = await runCli(
      UNINSTALL_PATH,
      ["--yes", "--purge"],
      {
        AGENT_OFFICE_HOME: fakeCwd,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      },
      undefined,
      { cwd: fakeCwd },
    );
    expect(cwdResult.code).toBe(1);
    expect(cwdResult.stderr).toContain("거절");
    expect(existsSync(fakeCwd)).toBe(true);

    const settingsDirResult = await runCli(
      UNINSTALL_PATH,
      ["--yes", "--purge"],
      {
        AGENT_OFFICE_HOME: settingsDir,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      },
    );
    expect(settingsDirResult.code).toBe(1);
    expect(settingsDirResult.stderr).toContain("거절");
    expect(existsSync(settingsDir)).toBe(true);
  });

  it("--purge: 남의 파일이 든 폴더는 남의 파일은 그대로 두고 우리 파일만 지우며, 다 못 지우면 종료 1", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };

    const installResult = await runCli(INSTALL_PATH, ["--yes"], env);
    expect(installResult.code).toBe(0);

    // 남의 파일을 섞어 둔다.
    writeFileSync(join(home, "precious.txt"), "내 소중한 메모");

    const uninstallResult = await runCli(
      UNINSTALL_PATH,
      ["--yes", "--purge"],
      env,
    );
    expect(uninstallResult.code).toBe(1);
    expect(uninstallResult.stderr).toContain("다른 파일이 있어");

    // 남의 파일은 그대로, 우리 파일(표시 파일 포함)만 사라졌다.
    expect(existsSync(home)).toBe(true);
    expect(readFileSync(join(home, "precious.txt"), "utf8")).toBe(
      "내 소중한 메모",
    );
    expect(existsSync(join(home, "token"))).toBe(false);
    expect(existsSync(join(home, "server.json"))).toBe(false);
    expect(existsSync(join(home, "hook.mjs"))).toBe(false);
    expect(existsSync(join(home, ".agent-office-home"))).toBe(false);
  });

  it("--purge: 표시 파일(.agent-office-home)이 없는 폴더는 설치기가 만든 게 아니라고 보고 아무것도 지우지 않는다", async () => {
    const home = makeTempHome();
    // 설치를 돌리지 않고, 표시 파일 없이 직접 파일을 만들어 둔다
    // (다른 프로젝트 폴더를 AGENT_OFFICE_HOME으로 잘못 가리킨 상황을 흉내낸다).
    writeFileSync(join(home, "token"), "다른 프로젝트의 token일 수도 있음");
    writeFileSync(join(home, "server.json"), JSON.stringify({ port: 1 }));
    writeFileSync(join(home, "hook.mjs"), "// 다른 프로젝트의 파일");

    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    const result = await runCli(UNINSTALL_PATH, ["--yes", "--purge"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "설치기가 만든 폴더가 아니라 지우지 않습니다",
    );

    // 아무것도 안 지워졌다.
    expect(existsSync(join(home, "token"))).toBe(true);
    expect(existsSync(join(home, "server.json"))).toBe(true);
    expect(existsSync(join(home, "hook.mjs"))).toBe(true);
  });

  // F10: 홈 폴더가 아예 없으면(설치한 적이 없거나 이미 지워짐) "설치기가 만든
  // 폴더가 아니라서" 거절(종료 1)하는 게 아니라 "지울 것이 없었다"(종료 0)로 본다.
  it("--purge: 홈 폴더가 아예 없으면 '지울 것이 없었습니다' + 종료 0", async () => {
    const parent = makeTempHome();
    const home = join(parent, "never-created");
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    expect(existsSync(home)).toBe(false);

    const result = await runCli(UNINSTALL_PATH, ["--yes", "--purge"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("지울 것이 없었습니다");
    expect(existsSync(home)).toBe(false);
  });

  it("--purge: classifyPurgeOutcome — 지운 게 없으면 '성공'이 아니라 '지울 것 없음'으로 구분한다", () => {
    expect(callLib("classifyPurgeOutcome", [true, null])).toBe("removed");
    expect(callLib("classifyPurgeOutcome", [false, null])).toBe(
      "nothing-to-remove",
    );
    expect(callLib("classifyPurgeOutcome", [false, { code: "ENOENT" }])).toBe(
      "nothing-to-remove",
    );
    expect(callLib("classifyPurgeOutcome", [true, { code: "ENOENT" }])).toBe(
      "removed",
    );
    expect(callLib("classifyPurgeOutcome", [true, { code: "ENOTEMPTY" }])).toBe(
      "left-behind",
    );
    expect(
      callLib("classifyPurgeOutcome", [false, { code: "ENOTEMPTY" }]),
    ).toBe("left-behind");
  });

  it("설치: 홈 경로가 이미 파일이면 스택 추적 대신 한 줄 안내·종료 1", async () => {
    const home = makeTempHome();
    rmSync(home, { recursive: true, force: true });
    writeFileSync(home, "나는 폴더가 아니라 파일입니다"); // home 경로 자체가 파일
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(1);
    expect(result.stderr.trim().split("\n")).toHaveLength(1); // 스택 추적이 아니라 한 줄
    expect(result.stderr).toContain("홈 폴더를 준비하지 못했습니다");
    expect(existsSync(settingsPath)).toBe(false);
  });

  // --- Important 2: 남의 빈/이상한 묶음을 지우지 않는다 -----------------------

  const weirdGroupCases: Array<{ name: string; group: unknown }> = [
    { name: "hooks가 빈 배열", group: { matcher: "Bash", hooks: [] } },
    { name: "hooks 키가 없음", group: { matcher: "Bash" } },
    { name: "hooks가 배열이 아닌 객체", group: { matcher: "Bash", hooks: {} } },
    { name: "묶음 자체가 null", group: null },
  ];

  it.each(weirdGroupCases)(
    "설치: 남의 이상한 묶음($name)은 사라지지 않고 우리 묶음이 추가된다",
    async ({ group }) => {
      const home = makeTempHome();
      const settingsDir = makeTempSettingsDir();
      const settingsPath = join(settingsDir, "settings.json");
      const fixture = { hooks: { PreToolUse: [group] } };
      writeFileSync(settingsPath, JSON.stringify(fixture, null, 2), "utf8");

      const result = await runCli(INSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      });
      expect(result.code).toBe(0);

      const settings = readSettings(settingsPath);
      const preToolUse = settings.hooks?.PreToolUse as unknown[];
      expect(preToolUse).toHaveLength(2);
      expect(preToolUse[0]).toEqual(group);
    },
  );

  it.each(weirdGroupCases)(
    "제거: 설치한 적 없는 settings($name)에 제거를 돌려도 파일을 쓰지 않는다",
    async ({ group }) => {
      const home = makeTempHome();
      const settingsDir = makeTempSettingsDir();
      const settingsPath = join(settingsDir, "settings.json");
      const fixture = { hooks: { PreToolUse: [group] } };
      const original = JSON.stringify(fixture, null, 2);
      writeFileSync(settingsPath, original, "utf8");

      const result = await runCli(UNINSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      });
      expect(result.code).toBe(0);
      expect(readFileSync(settingsPath, "utf8")).toBe(original);
    },
  );

  // --- Important 3: hooks 구조가 이상하면 아예 손대지 않는다 ------------------

  const invalidHooksCases: Array<{ name: string; hooks: unknown }> = [
    { name: "문자열", hooks: "abc" },
    { name: "배열", hooks: ["a", "b"] },
    { name: "숫자", hooks: 5 },
    { name: "이벤트 값이 문자열", hooks: { PreToolUse: "str" } },
    { name: "이벤트 값이 객체", hooks: { PreToolUse: { a: 1 } } },
    { name: "이벤트 값이 숫자", hooks: { PreToolUse: 7 } },
  ];

  it.each(invalidHooksCases)(
    "설치: hooks 구조가 이상하면($name) 종료 1, 파일 그대로, 홈 폴더도 안 만든다",
    async ({ hooks }) => {
      const home = makeTempHome();
      rmSync(home, { recursive: true, force: true });
      const settingsDir = makeTempSettingsDir();
      const settingsPath = join(settingsDir, "settings.json");
      const original = JSON.stringify({ hooks }, null, 2);
      writeFileSync(settingsPath, original, "utf8");

      const result = await runCli(INSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      });
      expect(result.code).toBe(1);
      expect(readFileSync(settingsPath, "utf8")).toBe(original);
      expect(existsSync(home)).toBe(false);
    },
  );

  it.each(invalidHooksCases)(
    "제거: hooks 구조가 이상하면($name) 종료 1, 파일 그대로",
    async ({ hooks }) => {
      const home = makeTempHome();
      const settingsDir = makeTempSettingsDir();
      const settingsPath = join(settingsDir, "settings.json");
      const original = JSON.stringify({ hooks }, null, 2);
      writeFileSync(settingsPath, original, "utf8");

      const result = await runCli(UNINSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      });
      expect(result.code).toBe(1);
      expect(readFileSync(settingsPath, "utf8")).toBe(original);
    },
  );

  // --- Minor: M1~M6, M8 --------------------------------------------------

  it("M2: settings 상위 폴더(~/.claude 역할)가 없으면 만들어서 설치한다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "nested", "deep", "settings.json");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);
    expect(existsSync(settingsPath)).toBe(true);
  });

  it("M6: 12개 밖의 이벤트 키에 있는 우리 핸들러도 제거된다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const hookPath = `${home.replace(/\\/g, "/")}/hook.mjs`;
    const fixture = {
      hooks: {
        PreCompact: [
          {
            hooks: [
              {
                type: "command",
                command: "node",
                args: [hookPath],
                async: true,
              },
            ],
          },
        ],
      },
    };
    writeFileSync(settingsPath, JSON.stringify(fixture, null, 2), "utf8");

    const result = await runCli(UNINSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const settings = readSettings(settingsPath);
    expect(settings.hooks).toBeUndefined();
  });

  it("M8: matcher·http·prompt 핸들러·모르는 키는 설치→재설치→제거 뒤에도 깊은 비교로 그대로", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const richFixture: SettingsFile = {
      someUnknownTopLevelKey: "keep me",
      language: "korean",
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [
              {
                type: "command",
                command: "node",
                args: ["x.mjs"],
                timeout: 3,
              },
            ],
          },
          { hooks: [{ type: "http", url: "https://example.com" }] },
          { hooks: [{ type: "prompt", prompt: "hi" }] },
        ],
        weirdUnknownEventKey: [
          {
            hooks: [{ type: "command", command: "node", args: ["y.mjs"] }],
          },
        ],
      },
    };
    writeFileSync(settingsPath, JSON.stringify(richFixture, null, 2), "utf8");

    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };
    expect((await runCli(INSTALL_PATH, ["--yes"], env)).code).toBe(0);
    expect((await runCli(INSTALL_PATH, ["--yes"], env)).code).toBe(0); // 재설치
    expect((await runCli(UNINSTALL_PATH, ["--yes"], env)).code).toBe(0);

    const settings = readSettings(settingsPath);
    expect(settings).toEqual(richFixture);
  });

  it("M8: 기존 백업은 다시 설치해도 덮이지 않고, 백업 바이트는 원본과 같다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    const original = JSON.stringify(KOREAN_GUARD_FIXTURE, null, 2);
    writeFileSync(settingsPath, original, "utf8");

    const env = {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    };
    expect((await runCli(INSTALL_PATH, ["--yes"], env)).code).toBe(0);
    const backupPath = `${settingsPath}.agent-office-backup`;
    expect(readFileSync(backupPath, "utf8")).toBe(original);

    // 내용이 또 바뀌는(재설치) 상황에서도 백업은 "처음 상태"를 유지해야 한다.
    expect((await runCli(INSTALL_PATH, ["--yes"], env)).code).toBe(0);
    expect(readFileSync(backupPath, "utf8")).toBe(original);
  });

  it("M8: server.json은 AGENT_OFFICE_SERVER_PORT 값을 쓰고 BOM이 없다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
      AGENT_OFFICE_SERVER_PORT: "5555",
    });
    expect(result.code).toBe(0);

    const buffer = readFileSync(join(home, "server.json"));
    expect(buffer[0]).not.toBe(0xef);
    const serverJson = readJson<{ port: number }>(join(home, "server.json"));
    expect(serverJson.port).toBe(5555);
  });

  it("M8: 복사한 hook.mjs 바이트는 저장소 원본 바이트와 같다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const copied = readFileSync(join(home, "hook.mjs"));
    const source = readFileSync(HOOK_SCRIPT_SOURCE_PATH);
    expect(copied.equals(source)).toBe(true);
  });

  // F7: hook.mjs 복사는 같은 폴더 임시 파일 → rename(원자적)이다 — 이미 낡은(다른
  // 내용의) hook.mjs가 있어도 통째로 새 내용으로 바뀌고, 임시 파일이 남지 않는다.
  it("F7: 낡은 hook.mjs가 있어도 다시 설치하면 원본과 같은 내용으로 통째로 바뀌고 임시 파일이 안 남는다", async () => {
    const home = makeTempHome();
    const settingsDir = makeTempSettingsDir();
    const settingsPath = join(settingsDir, "settings.json");
    writeFileSync(join(home, "hook.mjs"), "// 낡은 내용");

    const result = await runCli(INSTALL_PATH, ["--yes"], {
      AGENT_OFFICE_HOME: home,
      AGENT_OFFICE_CLAUDE_SETTINGS: settingsPath,
    });
    expect(result.code).toBe(0);

    const copied = readFileSync(join(home, "hook.mjs"));
    const source = readFileSync(HOOK_SCRIPT_SOURCE_PATH);
    expect(copied.equals(source)).toBe(true);

    const leftoverTmp = readdirSync(home).filter((name) =>
      name.includes(".tmp-"),
    );
    expect(leftoverTmp).toEqual([]);
  });

  // M5: settings.json이 심볼릭 링크인 경우 — 이 환경에서 링크를 만들 권한이
  // 없으면(Windows에서 흔함) 건너뛴다.
  const canSymlink = (() => {
    const probeDir = mkdtempSync(join(tmpdir(), "agent-office-symlink-probe-"));
    try {
      const target = join(probeDir, "target.txt");
      writeFileSync(target, "x");
      symlinkSync(target, join(probeDir, "link.txt"), "file");
      return true;
    } catch {
      return false;
    } finally {
      rmSync(probeDir, { recursive: true, force: true });
    }
  })();

  it.skipIf(!canSymlink)(
    "M5: settings.json이 심볼릭 링크면 실제 대상에 쓰고, 백업은 원래 경로 옆에 만든다",
    async () => {
      const home = makeTempHome();
      const settingsDir = makeTempSettingsDir();
      const realPath = join(settingsDir, "real-settings.json");
      const linkPath = join(settingsDir, "settings.json");
      const original = JSON.stringify(KOREAN_GUARD_FIXTURE, null, 2);
      writeFileSync(realPath, original, "utf8");
      symlinkSync(realPath, linkPath, "file");

      const result = await runCli(INSTALL_PATH, ["--yes"], {
        AGENT_OFFICE_HOME: home,
        AGENT_OFFICE_CLAUDE_SETTINGS: linkPath,
      });
      expect(result.code).toBe(0);

      // 링크는 여전히 링크고, 같은 실제 파일을 가리킨다.
      expect(lstatSync(linkPath).isSymbolicLink()).toBe(true);
      expect(readlinkSync(linkPath)).toBe(realPath);

      // 실제 파일 쪽에 설치 결과가 반영됐다.
      const realSettings = readSettings(realPath);
      expect(groupsFor(realSettings, "SessionStart")).toHaveLength(1);

      // 백업은 "원래 경로"(링크 경로) 옆에 생기고, 원본 그대로다.
      const backupPath = `${linkPath}.agent-office-backup`;
      expect(existsSync(backupPath)).toBe(true);
      expect(readFileSync(backupPath, "utf8")).toBe(original);
    },
  );
});

describe("루트 package.json", () => {
  it("hooks:install·hooks:uninstall 스크립트가 있다", () => {
    const rootPackageJsonPath = fileURLToPath(
      new URL("../package.json", import.meta.url),
    );
    const pkg = readJson<{ scripts: Record<string, string> }>(
      rootPackageJsonPath,
    );
    expect(pkg.scripts["hooks:install"]).toBe("node hooks/install.mjs");
    expect(pkg.scripts["hooks:uninstall"]).toBe("node hooks/uninstall.mjs");
  });
});
