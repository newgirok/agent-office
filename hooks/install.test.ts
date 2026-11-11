// install.mjs·uninstall.mjs를 자식 프로세스로 띄워 확인한다 — 설계 §4.2.
//
// 중요: 이 테스트는 AGENT_OFFICE_CLAUDE_SETTINGS·AGENT_OFFICE_HOME을 **반드시**
// 임시 경로로 지정해서만 install.mjs·uninstall.mjs를 실행한다. 실제
// ~/.claude/settings.json·~/.agent-office/는 절대 건드리지 않는다
// (사용자 확인은 Task 9에서, 컨트롤러가 처리한다).

import { afterEach, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const INSTALL_PATH = fileURLToPath(new URL("./install.mjs", import.meta.url));
const UNINSTALL_PATH = fileURLToPath(
  new URL("./uninstall.mjs", import.meta.url),
);
const HOOK_SETTINGS_URL = pathToFileURL(
  fileURLToPath(new URL("./hook-settings.mjs", import.meta.url)),
).href;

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
  command: string;
  args: string[];
  async?: boolean;
  timeout?: number;
}

interface HookGroup {
  hooks: HookHandler[];
}

interface SettingsFile {
  language?: string;
  disableAllHooks?: boolean;
  hooks?: Record<string, HookGroup[]>;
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
  if (!groups) {
    throw new Error(`settings.hooks.${event}가 없습니다`);
  }
  return groups;
}

function runCli(
  scriptPath: string,
  args: string[],
  env: Record<string, string | undefined>,
  stdin?: string,
): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      env: { ...process.env, ...env },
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

/** `hook-settings.mjs`의 `isHomeSafeToPurge`를 자식 프로세스에서 불러 결과만 받는다
 *  (`.ts`에서 `.mjs`를 정적으로 import하지 않기 위해 — 다른 테스트와 같은 방식). */
function isHomeSafeToPurge(
  home: string,
  env: Record<string, string | undefined>,
): boolean {
  const script = `import { isHomeSafeToPurge } from ${JSON.stringify(HOOK_SETTINGS_URL)};\nprocess.stdout.write(JSON.stringify(isHomeSafeToPurge(${JSON.stringify(home)}, ${JSON.stringify(env)})));`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`isHomeSafeToPurge 평가 실패: ${result.stderr}`);
  }
  return JSON.parse(result.stdout) as boolean;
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
      expect(handler?.args[0]?.toLowerCase()).toBe(
        expectedArgsPath.toLowerCase(),
      );
    }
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

    // korean-guard 항목이 깊은 비교로 그대로, 우리 핸들러는 별도 묶음으로 추가되어 길이가 2.
    const userPromptSubmitGroups = groupsFor(settings, "UserPromptSubmit");
    const stopGroups = groupsFor(settings, "Stop");
    expect(userPromptSubmitGroups).toHaveLength(2);
    expect(userPromptSubmitGroups).toContainEqual(originalUserPromptSubmit);
    expect(stopGroups).toHaveLength(2);
    expect(stopGroups).toContainEqual(originalStop);

    // 나머지 10개 이벤트는 우리 묶음 1개씩.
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
    // korean-guard 묶음 1개 + 우리 묶음 1개 = 2(두 번째 설치로 더 늘지 않음).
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

    // 같은 경로를 대소문자·백슬래시만 다르게 적어 둔다.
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
    // 교체되었으므로 PreToolUse는 묶음 1개뿐이고, command가 process.execPath로 바뀐다.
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
                command: "node", // 리터럴 "node" — 설치기가 쓰는 process.execPath와 다름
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

  it("settings.json 파싱 실패 → 종료 코드 1, 파일 바이트 그대로", async () => {
    const home = makeTempHome();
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

  it("--yes 없이 stdin에 n을 주면 설치하지 않고 파일이 그대로다", async () => {
    const home = makeTempHome();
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

  it("--purge로 제거하면 홈 폴더가 없어진다", async () => {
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

  it("isHomeSafeToPurge: .agent-office로 끝나거나 AGENT_OFFICE_HOME과 정확히 같을 때만 안전", () => {
    expect(isHomeSafeToPurge("/some/random/dir", {})).toBe(false);
    expect(isHomeSafeToPurge("/Users/me/.agent-office", {})).toBe(
      true,
    );
    expect(
      isHomeSafeToPurge("/custom/dir", { AGENT_OFFICE_HOME: "/custom/dir" }),
    ).toBe(true);
    expect(
      isHomeSafeToPurge("/custom/dir", { AGENT_OFFICE_HOME: "/other/dir" }),
    ).toBe(false);
  });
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
