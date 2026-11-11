// install.mjs·uninstall.mjs가 함께 쓰는 설정 조작 로직 — 설계 §4.2 "설치·제거기".
// 순수 JS, 의존성 없음. 이 파일 자체는 settings.json을 읽거나 쓰지 않는다(함수만 제공).
//
// 리뷰(1회차)에서 나온 "사용자 데이터를 잃게 하는 경로" 셋을 고친 버전:
//  1) --purge가 임의 폴더를 재귀 삭제하던 것 → 아는 파일만 지우고 비재귀 rmdir.
//  2) 남의 빈/이상한 묶음({hooks:[]}·matcher만 있음·hooks가 배열이 아님·null)을
//     "우리가 비운 것"으로 오인해 지우던 것 → 원래부터 우리 것이 없던 묶음은 그대로 둔다.
//  3) hooks 값이 배열이 아닌 settings(문자열·숫자·중첩 객체 등)를 만났을 때
//     스프레드·for...of로 깨지거나 던지던 것 → 미리 구조를 검사해 거절한다.
//
// 리뷰(2회차)에서 나온 추가 Important를 고친 부분:
//  - `--purge`는 설치기가 만든 폴더(표시 파일 `.agent-office-home`이 있는 폴더)에서만
//    동작한다. 경로 비교는 `realpathSync.native`로 실제 경로를 구해서 한다(8.3 짧은
//    이름 같은 OS 수준 별칭으로 검사를 피해 가지 못하게).
//  - "지운 게 없는데 성공했다고 하지 않는다"(거짓 성공 금지) — 실제로 지운 파일이
//    하나도 없고 폴더도 원래 없었으면 "지울 것이 없었습니다"로 구분해 알린다.

import {
  constants,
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

// 설치기가 만든 폴더임을 나타내는 표시 파일 — `--purge`는 이 파일이 있는 폴더에서만
// 움직인다(리뷰 2회차). 내용은 고정 문구 한 줄, 검사는 "있다/없다"만 본다.
export const MARKER_FILE_NAME = ".agent-office-home";
export const MARKER_FILE_CONTENT =
  "agent-office hooks:install이 만든 폴더입니다. 지우려면 pnpm hooks:uninstall --purge를 쓰세요.\n";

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

/** BOM을 벗기고 JSON.parse한다. 파싱 실패거나 배열·비객체면 `null`. */
function parseSettingsBytes(bytes) {
  const raw = bytes.toString("utf8");
  const stripped = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  let parsed;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  return parsed;
}

/**
 * settings.json을 읽는다. BOM이 있으면 벗기고 파싱한다. 파일이 없으면
 * `{ exists: false, settings: {} }`. 파싱 실패(또는 객체가 아님)면
 * `{ exists: true, parseError: true }` — 이때 `settings`는 쓰지 않는다.
 */
export function readSettingsRaw(path) {
  const bytes = readFileBytesIfExists(path);
  if (bytes === null) {
    return { exists: false, parseError: false, settings: {} };
  }
  const parsed = parseSettingsBytes(bytes);
  if (parsed === null) {
    return { exists: true, parseError: true, settings: null };
  }
  return { exists: true, parseError: false, settings: parsed };
}

/**
 * F8: settings.json의 원 바이트 스냅샷(파일이 없으면 `null`) — 사용자 확인을
 * 기다리는 동안(또는 그 전후로) 다른 프로세스가 파일을 바꾸지 않았는지 보려고 쓴다.
 */
export function readFileBytesIfExists(path) {
  try {
    return readFileSync(path);
  } catch (err) {
    if (err.code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

/**
 * Task 7: settings.json을 **한 번만** 읽어, 파싱 결과와(재확인용) 원 바이트
 * 스냅샷을 함께 돌려준다. `readSettingsRaw`와 `readFileBytesIfExists`를 따로
 * 부르면 그 사이 틈에 파일이 바뀔 수 있어, 한 번 읽은 바이트로 둘 다 만든다.
 * 실패 모양은 `readSettingsRaw`를 그대로 따른다(`exists`·`parseError`·
 * `settings`), 성공·실패를 `ok`로 구분하고 `bytes`(재확인 스냅샷)를 더한다.
 */
export function readSettingsOnce(path) {
  const bytes = readFileBytesIfExists(path);
  if (bytes === null) {
    return {
      ok: true,
      bytes: null,
      exists: false,
      parseError: false,
      settings: {},
    };
  }
  const parsed = parseSettingsBytes(bytes);
  if (parsed === null) {
    return { ok: false, bytes, exists: true, parseError: true, settings: null };
  }
  return { ok: true, bytes, exists: true, parseError: false, settings: parsed };
}

/** F8: 두 스냅샷(`readFileBytesIfExists`의 결과, `Buffer | null`)이 같은지 본다. */
export function snapshotsEqual(a, b) {
  if (a === null || b === null) {
    return a === b;
  }
  return a.equals(b);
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
  } catch (err) {
    try {
      rmSync(tmpPath, { force: true });
    } catch {
      // 지우기 실패는 무시한다 — 아래에서 원래 문제를 한 줄로 알린다.
    }
    throw new Error(
      `설정 파일을 바꿔 쓰지 못했습니다(rename 실패, ${err.code ?? "unknown"}): ${path}`,
    );
  }
  const verify = readFileSync(path, "utf8");
  if (verify !== content) {
    throw new Error(`설정 파일을 썼지만 다시 읽은 내용이 다릅니다: ${path}`);
  }
}

/**
 * F7: 파일을 원자적으로 복사한다(`hook.mjs` 복사용) — `writeSettingsAtomic`과 같은
 * 방식으로, 같은 폴더의 임시 파일에 **독점 생성**(`COPYFILE_EXCL`)한 뒤 rename한다.
 * 중간에 죽어도(크래시·강제 종료) 목적지 파일은 "이전 내용 그대로"거나 "새 내용
 * 그대로"만 있고, 절반만 써진 상태로는 남지 않는다. rename이 실패하면 임시
 * 파일을 지우고 한 줄 오류로 다시 던진다.
 */
export function copyFileAtomic(srcPath, destPath) {
  const dir = dirname(destPath);
  const tmpPath = join(
    dir,
    `.${basename(destPath)}.tmp-${process.pid}-${Date.now()}`,
  );
  copyFileSync(srcPath, tmpPath, constants.COPYFILE_EXCL);
  try {
    renameSync(tmpPath, destPath);
  } catch (err) {
    try {
      rmSync(tmpPath, { force: true });
    } catch {
      // 지우기 실패는 무시한다 — 아래에서 원래 문제를 한 줄로 알린다.
    }
    throw new Error(
      `파일을 바꿔 쓰지 못했습니다(rename 실패, ${err.code ?? "unknown"}): ${destPath}`,
    );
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
 * 경로를 "실제 경로" 기준으로 비교용으로 바꾼다. 존재하면 `realpathSync.native`로
 * OS가 실제로 가리키는 경로를 구한다(Windows 8.3 짧은 이름(`LONGFO~1`) 같은 별칭이
 * `resolve`만으로는 다른 경로로 보여 검사를 피해 갈 수 있기 때문 — 리뷰 2회차).
 * 없으면(아직 안 만들어진 폴더 등) `resolve`로 되돌아간다.
 */
export function toComparablePath(path) {
  try {
    return realpathSync.native(resolve(path));
  } catch {
    return resolve(path);
  }
}

/**
 * `--purge`로 홈 폴더를 지워도 안전한지 본다. `home`이 드라이브 루트거나,
 * 실제 사용자 홈 폴더(`context.homeDir`)·settings 파일이 들어 있는 폴더
 * (`context.settingsDir`)·현재 작업 폴더(`context.cwd`) 중 하나와 같거나 그보다
 * 위(조상) 폴더면 거절한다 — 그 세 곳 중 하나를 지우게 될 위험이 있기 때문이다.
 * 비교는 `toComparablePath`로 실제 경로를 구한 뒤 한다.
 */
export function canPurgeHome(home, context) {
  const resolvedHome = toComparablePath(home);
  if (isFilesystemRoot(resolvedHome)) {
    return false;
  }
  const targets = [context.homeDir, context.settingsDir, context.cwd].filter(
    (t) => typeof t === "string" && t.length > 0,
  );
  for (const target of targets) {
    if (isSameOrAncestor(resolvedHome, toComparablePath(target))) {
      return false;
    }
  }
  return true;
}

/**
 * `removedAny`(우리 파일을 실제로 하나라도 지웠는지)와 `rmdirError`(`rmdirSync(home)`이
 * 던진 오류, 성공했으면 `null`)를 보고 최종 상태를 정한다. "거짓 성공 금지"(리뷰
 * 2회차) — 지운 게 하나도 없고 폴더도 원래 없었으면(`ENOENT`) `"removed"`가 아니라
 * `"nothing-to-remove"`로 구분한다. 이 결정 로직만 떼어내 단위 테스트한다(실제
 * 트리거 조건인 Windows 경로 끝 `.`·공백 같은 OS 수준 경쟁은 테스트로 그대로
 * 재현하기 어려워, 로직 자체를 직접 검사한다).
 */
export function classifyPurgeOutcome(removedAny, rmdirError) {
  if (rmdirError === null || rmdirError === undefined) {
    return removedAny ? "removed" : "nothing-to-remove";
  }
  if (rmdirError.code === "ENOENT") {
    return removedAny ? "removed" : "nothing-to-remove";
  }
  return "left-behind";
}

/**
 * `--purge`: 표시 파일(`.agent-office-home`)이 있는 폴더에서만 움직인다 — 없으면
 * 이 폴더가 설치기가 만든 게 아니라고 보고 아무것도 지우지 않는다(`"not-managed"`).
 * 있으면 우리가 아는 파일(`token`·`server.json`·`hook.mjs`·표시 파일)만 하나씩
 * 지우고, 폴더는 **비재귀**로 지운다(`rmdirSync`). 최종 상태는
 * `classifyPurgeOutcome`로 정한다 — `"not-managed"`·`"removed"`·
 * `"nothing-to-remove"`·`"left-behind"` 중 하나.
 *
 * F10: 홈 폴더가 아예 없으면(설치한 적이 없거나 이미 지워짐) "남의 폴더라서
 * 거절"(`"not-managed"`)이 아니라 "지울 게 없었다"(`"nothing-to-remove"`)로 본다 —
 * 폴더가 존재하는데 표시 파일만 없는 경우(남의 폴더를 잘못 가리킨 경우)와는 달리,
 * 처음부터 아무것도 없었던 경우는 사용자 데이터를 건드릴 위험이 없다.
 */
export function purgeManagedHome(home) {
  if (!existsSync(home)) {
    return { status: "nothing-to-remove" };
  }
  if (!existsSync(join(home, MARKER_FILE_NAME))) {
    return { status: "not-managed" };
  }
  let removedAny = false;
  for (const name of ["token", "server.json", "hook.mjs", MARKER_FILE_NAME]) {
    const filePath = join(home, name);
    if (existsSync(filePath)) {
      try {
        rmSync(filePath, { force: true });
        removedAny = true;
      } catch {
        // 못 지워도 계속한다 — 아래 rmdirSync가 "다른 게 남았는지"로 최종 판정한다.
      }
    }
  }
  try {
    rmdirSync(home);
    return { status: classifyPurgeOutcome(removedAny, null) };
  } catch (err) {
    return { status: classifyPurgeOutcome(removedAny, err) };
  }
}
