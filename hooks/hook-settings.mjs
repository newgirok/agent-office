// install.mjs·uninstall.mjs가 함께 쓰는 설정 조작 로직 — 설계 §4.2 "설치·제거기".
// 순수 JS, 의존성 없음. 이 파일 자체는 settings.json을 읽거나 쓰지 않는다(함수만 제공).

import {
  existsSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  renameSync,
} from "node:fs";
import { dirname, basename, join } from "node:path";
import { createInterface } from "node:readline/promises";

export const HOME_DIR_NAME = ".agent-office";

// 설계 §4.2 "4." — 우리가 등록하는 12개 이벤트.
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
 * 이벤트 하나의 핸들러 묶음 배열에서 우리 핸들러만 뺀다. 빈 묶음은 통째로 버린다.
 * 바뀐 게 없는 묶음은 원래 객체를 그대로 돌려준다(불필요한 복제 없음).
 */
export function removeOurHandler(groups, hookPathForArgs) {
  const result = [];
  for (const group of groups ?? []) {
    const hooksList = Array.isArray(group?.hooks) ? group.hooks : [];
    const filtered = hooksList.filter((h) => !isOurHandler(h, hookPathForArgs));
    if (filtered.length === 0) {
      continue;
    }
    result.push(
      filtered.length === hooksList.length
        ? group
        : { ...group, hooks: filtered },
    );
  }
  return result;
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
 * 제거: 12개 이벤트에서 우리 핸들러만 뺀다. 빈 이벤트 키는 지운다. 결과로 남는
 * 이벤트가 하나도 없으면 `undefined`(= `hooks` 키 자체를 지운다는 뜻).
 */
export function uninstallNextHooks(currentHooks, hookPathForArgs) {
  if (!currentHooks) {
    return undefined;
  }
  const next = { ...currentHooks };
  for (const event of HOOK_EVENTS) {
    if (!(event in next)) {
      continue;
    }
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

/** 12개 이벤트 중 내용이 바뀌는 이벤트 이름만 돌려준다(확인 화면용). */
export function diffEvents(beforeHooks, afterHooks) {
  return HOOK_EVENTS.filter((event) => {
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
 * settings.json을 원자적으로 쓴다: 같은 폴더의 임시 파일에 쓰고 rename한 뒤 다시
 * 읽어 확인한다. UTF-8, BOM 없음, 2칸 들여쓰기 + 끝 줄바꿈.
 */
export function writeSettingsAtomic(path, settingsObject) {
  const content = `${JSON.stringify(settingsObject, null, 2)}\n`;
  const dir = dirname(path);
  const tmpPath = join(
    dir,
    `.${basename(path)}.tmp-${process.pid}-${Date.now()}`,
  );
  writeFileSync(tmpPath, content, "utf8");
  renameSync(tmpPath, path);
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

/** `<프롬프트>`를 보여 주고 한 줄을 읽는다. `y`·`Y`만 `true`. */
export async function confirm(promptText) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(promptText);
    return answer.trim().toLowerCase() === "y";
  } finally {
    rl.close();
  }
}

/**
 * `--purge`로 홈 폴더를 지워도 안전한지 본다: 경로가 `.agent-office`로
 * 끝나거나, `AGENT_OFFICE_HOME` 값과 정확히 같을 때만 안전하다(그 밖엔 거절).
 */
export function isHomeSafeToPurge(home, env) {
  const normalized = normalizeForCompare(home);
  const endsWithDefaultName =
    normalized.endsWith("/" + HOME_DIR_NAME.toLowerCase()) ||
    normalized === HOME_DIR_NAME.toLowerCase();
  const matchesEnvHome =
    typeof env.AGENT_OFFICE_HOME === "string" &&
    env.AGENT_OFFICE_HOME !== "" &&
    home === env.AGENT_OFFICE_HOME;
  return endsWithDefaultName || matchesEnvHome;
}
