// install.mjs·uninstall.mjs가 함께 쓰는 설정 조작 로직 — 설계 §4.2 "설치·제거기".
// 순수 JS, 의존성 없음. 이 파일 자체는 settings.json을 읽거나 쓰지 않는다(함수만 제공).
//
// 리뷰(1회차)에서 나온 "사용자 데이터를 잃게 하는 경로" 셋을 고친 버전:
//  1) --purge가 임의 폴더를 재귀 삭제하던 것 → 아는 파일만 지우고 비재귀 rmdir.
//  2) 남의 빈/이상한 묶음({hooks:[]}·matcher만 있음·hooks가 배열이 아님·null)을
//     "우리가 비운 것"으로 오인해 지우던 것 → 원래부터 우리 것이 없던 묶음은 그대로 둔다.
//  3) hooks 값이 배열이 아닌 settings(문자열·숫자·중첩 객체 등)를 만났을 때
//     스프레드·for...of로 깨지거나 던지던 것 → 미리 구조를 검사해 거절한다.

import {
  existsSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  renameSync,
  rmSync,
  rmdirSync,
  realpathSync,
} from "node:fs";
import {
  dirname,
  basename,
  join,
  resolve,
  parse as parsePath,
} from "node:path";
import { createInterface } from "node:readline/promises";

export const HOME_DIR_NAME = ".agent-office";

// 설계 §4.2 "4." — 우리가 등록하는 12개 이벤트(설치가 새로 붙이는 대상).
export const HOOK_EVENTS = [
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

/** `AGENT_OFFICE_HOME`이 있으면 그 경로, 없으면 `<homeDir>/.agent-office`. */
export function resolveHome(env, homeDir) {
  return env.AGENT_OFFICE_HOME || join(homeDir, HOME_DIR_NAME);
}

/** `AGENT_OFFICE_CLAUDE_SETTINGS`가 있으면 그 경로, 없으면 `<homeDir>/.claude/settings.json`. */
export function resolveSettingsPath(env, homeDir) {
  return (
    env.AGENT_OFFICE_CLAUDE_SETTINGS ||
    join(homeDir, ".claude", "settings.json")
  );
}

/** 경로를 비교용으로 정규화한다(소문자, `\`를 `/`로). */
function normalizeForCompare(path) {
  return path.replace(/\\/g, "/").toLowerCase();
}

/** 경로를 저장용으로 정규화한다(`\`를 `/`로, 대소문자는 그대로 둔다). */
export function toPosixPath(path) {
  return path.replace(/\\/g, "/");
}

/** 우리가 설치한 hook 핸들러 객체를 만든다. matcher 없음, timeout·onFailure 없음. */
export function buildHandler(execPath, hookPathForArgs) {
  return {
    type: "command",
    command: execPath,
    args: [hookPathForArgs],
    async: true,
  };
}

/**
 * 핸들러 항목이 우리 것인지 본다. `args[0]`을 정규화해 비교한다 — `command`(node 실행
 * 위치)가 달라도 같은 hook.mjs 경로를 가리키면 우리 것으로 본다.
 */
function isOurHandler(handlerEntry, hookPathForArgs) {
  if (handlerEntry === null || typeof handlerEntry !== "object") {
    return false;
  }
  const args = handlerEntry.args;
  if (!Array.isArray(args) || typeof args[0] !== "string") {
    return false;
  }
  return normalizeForCompare(args[0]) === normalizeForCompare(hookPathForArgs);
}

/**
 * 이벤트 하나의 핸들러 묶음 배열에서 우리 핸들러만 뺀다.
 *
 * 중요: 묶음에 우리 핸들러가 **하나도 없으면**(이미 비어 있던 `{hooks:[]}`,
 * `hooks`가 없거나 배열이 아닌 묶음, `null` 등) 그 묶음을 **원래 객체 그대로** 둔다.
 * 묶음을 통째로 버리는 건 "우리 핸들러를 빼고 나니 비게 된" 경우뿐이다 — 남의
 * 이상한 모양의 묶음을 "우리가 비운 것"으로 오인해 지우지 않기 위한 구분이다.
 */
export function removeOurHandler(groups, hookPathForArgs) {
  const result = [];
  for (const group of groups ?? []) {
    if (
      group === null ||
      typeof group !== "object" ||
      !Array.isArray(group.hooks)
    ) {
      // 우리가 만든 모양이 아니다(hooks가 없거나 배열이 아님, null 등) — 손대지 않는다.
      result.push(group);
      continue;
    }
    const hooksList = group.hooks;
    const filtered = hooksList.filter((h) => !isOurHandler(h, hookPathForArgs));
    if (filtered.length === hooksList.length) {
      // 우리 핸들러가 원래 없었다 — 빈 배열이었어도 그대로 둔다.
      result.push(group);
      continue;
    }
    if (filtered.length === 0) {
      // 우리 핸들러만 있던 묶음 — 통째로 버린다.
      continue;
    }
    result.push({ ...group, hooks: filtered });
  }
  return result;
}

/**
 * `hooks` 값의 구조가 우리가 다룰 수 있는 모양인지 본다: 없으면(undefined) 괜찮고,
 * 있으면 평범한 객체(배열·null 아님)여야 하고, 그 안의 모든 이벤트 키 값은 배열이어야
 * 한다(우리가 등록한 12개뿐 아니라 다른 이벤트 키도 포함 — 손대지 않을 키라도 구조가
 * 이상하면 object 스프레드·for...of에서 깨질 수 있어 미리 거절한다).
 */
export function isValidHooksStructure(hooks) {
  if (hooks === undefined) {
    return true;
  }
  if (hooks === null || typeof hooks !== "object" || Array.isArray(hooks)) {
    return false;
  }
  for (const key of Object.keys(hooks)) {
    if (!Array.isArray(hooks[key])) {
      return false;
    }
  }
  return true;
}

/** 설치: 12개 이벤트 모두에서 우리 핸들러를 빼고 새 핸들러 묶음을 다시 붙인다. */
export function installNextHooks(currentHooks, hookPathForArgs, execPath) {
  const next = { ...(currentHooks ?? {}) };
  const handler = buildHandler(execPath, hookPathForArgs);
  for (const event of HOOK_EVENTS) {
    const existing = currentHooks?.[event] ?? [];
    const withoutOurs = removeOurHandler(existing, hookPathForArgs);
    next[event] = [...withoutOurs, { hooks: [handler] }];
  }
  return next;
}

/**
 * 제거: `hooks`에 있는 **모든** 이벤트 키(12개로 한정하지 않음 — 판별은 `args[0]`
 * 경로라 어떤 이벤트에 있어도 안전하게 찾아낸다)에서 우리 핸들러만 뺀다. 빈 이벤트
 * 키는 지운다. 결과로 남는 이벤트가 하나도 없으면 `undefined`(= `hooks` 키 자체를
 * 지운다는 뜻).
 */
export function uninstallNextHooks(currentHooks, hookPathForArgs) {
  if (!currentHooks) {
    return undefined;
  }
  const next = { ...currentHooks };
  for (const event of Object.keys(currentHooks)) {
    const withoutOurs = removeOurHandler(next[event], hookPathForArgs);
    if (withoutOurs.length === 0) {
      delete next[event];
    } else {
      next[event] = withoutOurs;
    }
  }
  return Object.keys(next).length === 0 ? undefined : next;
}

/** 설치 뒤 settings 전체 객체(다른 키는 그대로 두고 `hooks`만 바꾼다). */
export function installNextSettings(settings, hookPathForArgs, execPath) {
  return {
    ...settings,
    hooks: installNextHooks(settings.hooks, hookPathForArgs, execPath),
  };
}

/** 제거 뒤 settings 전체 객체. */
export function uninstallNextSettings(settings, hookPathForArgs) {
  const nextHooks = uninstallNextHooks(settings.hooks, hookPathForArgs);
  const next = { ...settings };
  if (nextHooks === undefined) {
    delete next.hooks;
  } else {
    next.hooks = nextHooks;
  }
  return next;
}

/** `eventNames` 중 내용이 바뀌는 이벤트 이름만 돌려준다(확인 화면용). */
export function diffEvents(beforeHooks, afterHooks, eventNames = HOOK_EVENTS) {
  return eventNames.filter((event) => {
    const before = JSON.stringify(beforeHooks?.[event] ?? []);
    const after = JSON.stringify(afterHooks?.[event] ?? []);
    return before !== after;
  });
}

/**
 * settings.json을 읽는다. BOM이 있으면 벗기고 파싱한다. 파일이 없으면
 * `{ exists: false, settings: {} }`. 파싱 실패(또는 객체가 아님)면
 * `{ exists: true, parseError: true }` — 이때 `settings`는 쓰지 않는다.
 */
export function readSettingsRaw(path) {
  if (!existsSync(path)) {
    return { exists: false, parseError: false, settings: {} };
  }
  const raw = readFileSync(path, "utf8");
  const stripped = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  let parsed;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return { exists: true, parseError: true, settings: null };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { exists: true, parseError: true, settings: null };
  }
  return { exists: true, parseError: false, settings: parsed };
}

/**
 * settings.json을 원자적으로 쓴다: 같은 폴더의 임시 파일에 **독점 생성**(`flag: "wx"`)
 * 하고 rename한 뒤 다시 읽어 확인한다. rename이 실패하면 임시 파일을 지우고 한 줄
 * 오류로 다시 던진다(스택 추적 대신). UTF-8, BOM 없음, 2칸 들여쓰기 + 끝 줄바꿈.
 */
export function writeSettingsAtomic(path, settingsObject) {
  const content = `${JSON.stringify(settingsObject, null, 2)}\n`;
  const dir = dirname(path);
  const tmpPath = join(
    dir,
    `.${basename(path)}.tmp-${process.pid}-${Date.now()}`,
  );
  writeFileSync(tmpPath, content, { encoding: "utf8", flag: "wx" });
  try {
    renameSync(tmpPath, path);
  } catch {
    try {
      rmSync(tmpPath, { force: true });
    } catch {
      // 지우기 실패는 무시한다 — 아래에서 원래 문제를 한 줄로 알린다.
    }
    throw new Error(`설정 파일을 바꿔 쓰지 못했습니다(rename 실패): ${path}`);
  }
  const verify = readFileSync(path, "utf8");
  if (verify !== content) {
    throw new Error(`설정 파일을 썼지만 다시 읽은 내용이 다릅니다: ${path}`);
  }
}

/** 백업이 없을 때만 만든다(처음 상태 보존). settings 파일이 없으면 아무 일도 안 한다. */
export function backupIfMissing(path) {
  const backupPath = `${path}.agent-office-backup`;
  if (existsSync(backupPath) || !existsSync(path)) {
    return;
  }
  copyFileSync(path, backupPath);
}

/**
 * settings.json이 심볼릭 링크일 때 실제로 써야 할 경로를 돌려준다(링크 자체를
 * 지우고 평범한 파일로 바꿔 버리지 않기 위해). 없거나 링크가 아니면 입력을 그대로
 * 돌려준다. 백업 파일 이름은 이 경로가 아니라 원래 경로(`settingsPath`) 기준이다.
 */
export function resolveWriteTarget(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** `<프롬프트>`를 보여 주고 한 줄을 읽는다. `y`·`Y`만 `true`. 질문 중 EOF(입력이
 *  끝남)면 취소(`false`)로 본다 — 멈춰 기다리지 않는다. */
export function confirm(promptText) {
  return new Promise((resolvePromise) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    let settled = false;
    function finish(value) {
      if (settled) {
        return;
      }
      settled = true;
      resolvePromise(value);
    }
    rl.on("close", () => finish(false));
    rl.question(promptText).then(
      (answer) => {
        finish(answer.trim().toLowerCase() === "y");
        rl.close();
      },
      () => {
        finish(false);
        rl.close();
      },
    );
  });
}

function isFilesystemRoot(absolutePath) {
  return parsePath(absolutePath).root === absolutePath;
}

/** 두 경로를 같은 것으로, 또는 `ancestor`가 `target`보다 위(조상)인지 본다(대소문자
 *  구분 없음, `\`·`/` 구분 없음 — Windows 기준). */
function isSameOrAncestor(ancestor, target) {
  const a = normalizeForCompare(ancestor);
  const t = normalizeForCompare(target);
  if (a === t) {
    return true;
  }
  const withSep = a.endsWith("/") ? a : `${a}/`;
  return t.startsWith(withSep);
}

/**
 * `--purge`로 홈 폴더를 지워도 안전한지 본다. `home`이 드라이브 루트거나,
 * 실제 사용자 홈 폴더(`context.homeDir`)·settings 파일이 들어 있는 폴더
 * (`context.settingsDir`)·현재 작업 폴더(`context.cwd`) 중 하나와 같거나 그보다
 * 위(조상) 폴더면 거절한다 — 그 세 곳 중 하나를 지우게 될 위험이 있기 때문이다.
 */
export function canPurgeHome(home, context) {
  const resolvedHome = resolve(home);
  if (isFilesystemRoot(resolvedHome)) {
    return false;
  }
  const targets = [context.homeDir, context.settingsDir, context.cwd].filter(
    (t) => typeof t === "string" && t.length > 0,
  );
  for (const target of targets) {
    if (isSameOrAncestor(resolvedHome, resolve(target))) {
      return false;
    }
  }
  return true;
}

/**
 * `--purge`: 우리가 아는 파일(`token`·`server.json`·`hook.mjs`)만 하나씩 지우고,
 * 폴더는 **비재귀**로 지운다(`rmdirSync`) — 다른 파일이 남아 있으면 비지 않아
 * 실패하고, 그 폴더는 그대로 둔다.
 */
export function purgeKnownFiles(home) {
  for (const name of ["token", "server.json", "hook.mjs"]) {
    try {
      rmSync(join(home, name), { force: true });
    } catch {
      // 없거나 못 지워도 폴더 삭제 시도는 계속한다 — 아래 rmdirSync가 최종 판정.
    }
  }
  try {
    rmdirSync(home);
    return true;
  } catch (err) {
    if (err.code === "ENOENT") {
      return true; // 이미 없음 — 지운 것으로 본다.
    }
    return false; // 비지 않음(다른 파일이 있음) 등 — 폴더를 남긴다.
  }
}
