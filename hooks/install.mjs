// hook 설치기 — 설계 §4.2 "설치·제거기". `pnpm hooks:install`로 돈다.
// 순수 JS, 의존성 없음. 이 출력은 사용자의 터미널용이라 stdout·stderr를 쓴다
// (hook 스크립트 자체와 다름 — S8은 hook.mjs에만 적용된다).
//
// 사용자의 실제 ~/.claude/settings.json·~/.agent-office/를 건드리는 일은
// 승인 필수 영역이라, 테스트·자동화는 반드시 AGENT_OFFICE_CLAUDE_SETTINGS·
// AGENT_OFFICE_HOME을 임시 경로로 지정해서만 이 스크립트를 실행한다.

import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  backupIfMissing,
  buildHandler,
  confirm,
  copyFileAtomic,
  diffEvents,
  installNextSettings,
  isValidHooksStructure,
  MARKER_FILE_CONTENT,
  MARKER_FILE_NAME,
  readFileBytesIfExists,
  readSettingsOnce,
  resolveHome,
  resolveSettingsPath,
  resolveWriteTarget,
  snapshotsEqual,
  toPosixPath,
  writeSettingsAtomic,
} from "./hook-settings.mjs";

const SELF_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SERVER_PORT = 4280;
const PORT_PATTERN = /^[0-9]+$/;

/**
 * `AGENT_OFFICE_SERVER_PORT`를 읽는다(1~65535 정수, 없으면 기본 4280).
 * `packages/shared/src/config.ts`의 `readPort`와 같은 규칙 — `.mjs`는 그 TS 파일을
 * import할 수 없어 그대로 옮겨 둔다.
 */
function readServerPort(env) {
  const raw = env.AGENT_OFFICE_SERVER_PORT;
  if (raw === undefined || raw === "") {
    return DEFAULT_SERVER_PORT;
  }
  if (!PORT_PATTERN.test(raw) || Number(raw) < 1 || Number(raw) > 65535) {
    throw new Error(
      `AGENT_OFFICE_SERVER_PORT must be an integer between 1 and 65535, got ${JSON.stringify(raw)}`,
    );
  }
  return Number(raw);
}

/** `<home>/token`이 없으면 만든다(`flag: "wx"` — 있으면 그대로 둔다). */
function ensureToken(home) {
  const path = join(home, "token");
  try {
    writeFileSync(path, randomBytes(32).toString("base64url"), {
      flag: "wx",
      mode: 0o600,
    });
  } catch (err) {
    if (err.code !== "EEXIST") {
      throw err;
    }
  }
}

/**
 * 설치가 끝난 뒤에만 부르는, 홈 폴더 쪽 파일 준비(표시 파일·토큰·server.json·
 * hook.mjs 복사). 표시 파일(`.agent-office-home`)이 있어야 `--purge`가 이 폴더를
 * 우리가 만든 것으로 인정한다(리뷰 2회차).
 */
function prepareHomeFiles(home, port) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  writeFileSync(join(home, MARKER_FILE_NAME), MARKER_FILE_CONTENT, {
    encoding: "utf8",
    mode: 0o600,
  });
  ensureToken(home);
  writeFileSync(
    join(home, "server.json"),
    `${JSON.stringify({ port })}\n`,
    "utf8",
  );
  // F7: 같은 폴더 임시 파일 → rename(원자적) — settings 쓰기와 같은 방식(복사 중간에
  // 죽어도 hook.mjs가 반쪼가리로 남지 않는다).
  copyFileAtomic(
    join(SELF_DIR, "agent-office-hook.mjs"),
    join(home, "hook.mjs"),
  );
}

function printPlan(settingsPath, changedEvents, handler, home) {
  console.log(`settings.json에 핸들러를 설치합니다: ${settingsPath}`);
  if (changedEvents.length === 0) {
    console.log("바뀌는 이벤트가 없습니다(이미 최신 상태로 설치되어 있음).");
  } else {
    console.log("바뀌는 이벤트:");
    for (const event of changedEvents) {
      console.log(`  - ${event}`);
    }
  }
  console.log("넣을 핸들러:");
  console.log(`  command: ${handler.command}`);
  console.log(`  args: ${JSON.stringify(handler.args)}`);
  // F9: settings.json 말고도 홈 폴더 쪽에 파일을 만들거나 덮어쓴다는 것도 확인
  // 화면에 보여준다 — 사용자가 실제로 무엇이 바뀌는지 알고 확인하게 한다.
  console.log(
    `${home}에 token·server.json·hook.mjs·.agent-office-home을 만들거나 덮어씁니다.`,
  );
}

async function main() {
  const env = process.env;
  const yes = process.argv.includes("--yes");

  let port;
  try {
    port = readServerPort(env);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }

  const home = resolveHome(env, homedir());
  const settingsPath = resolveSettingsPath(env, homedir());

  // settings를 먼저(한 번만) 읽어 검사한다 — 여기서 중단되면(파싱 실패·구조 이상)
  // 홈 폴더 쪽은 전혀 만들지 않는다(리뷰 M1). F8: 같이 떠 둔 바이트 스냅샷은 사용자
  // 확인을 기다리는 동안(또는 그 전후로)이나 `prepareHomeFiles` 같은 다른 I/O를
  // 하는 동안 다른 프로세스가 settings.json을 바꾸지 않았는지, 아래에서 두 번
  // 다시 비교할 때 쓴다.
  const readResult = readSettingsOnce(settingsPath);
  const settingsSnapshotBeforeConfirm = readResult.bytes;
  if (!readResult.ok) {
    console.error(
      `settings.json을 읽을 수 없습니다(JSON 파싱 실패, 손대지 않습니다): ${settingsPath}`,
    );
    process.exitCode = 1;
    return;
  }
  const settings = readResult.settings;
  if (!isValidHooksStructure(settings.hooks)) {
    console.error(
      `settings.json의 hooks 구조가 예상과 달라 손대지 않습니다: ${settingsPath}`,
    );
    process.exitCode = 1;
    return;
  }

  const hookPathForArgs = toPosixPath(resolve(join(home, "hook.mjs")));
  const handler = buildHandler(process.execPath, hookPathForArgs);
  const nextSettings = installNextSettings(
    settings,
    hookPathForArgs,
    process.execPath,
  );
  const changedEvents = diffEvents(settings.hooks, nextSettings.hooks);

  printPlan(settingsPath, changedEvents, handler, home);
  if (settings.disableAllHooks === true) {
    console.log(
      "경고: disableAllHooks가 true로 설정되어 있어 hook이 실행되지 않습니다. 설치는 계속합니다.",
    );
  }

  if (!yes) {
    const ok = await confirm("계속할까요? (y/N) ");
    if (!ok) {
      console.log("설치를 취소했습니다.");
      return;
    }
  }

  // settings 상위 폴더(예: ~/.claude)가 없을 수 있다(리뷰 M2).
  mkdirSync(dirname(settingsPath), { recursive: true });

  // 첫 재확인(F8): 확인 질문을 기다리는 동안 settings.json이 바뀌었으면, 홈
  // 폴더 쪽에 손대기 전에 멈춘다(Task 7 — 그 전에는 이 재확인보다 먼저 홈
  // 폴더를 만들어, "settings는 안 바뀌고 홈 폴더만 이미 생긴" 상태로 멈출 수
  // 있었다).
  if (
    !snapshotsEqual(
      settingsSnapshotBeforeConfirm,
      readFileBytesIfExists(settingsPath),
    )
  ) {
    console.error(
      "확인하는 동안 settings.json이 바뀌었습니다. 다시 실행하세요.",
    );
    process.exitCode = 1;
    return;
  }

  // 첫 재확인을 지난 뒤에만 홈 폴더 쪽에 손을 댄다(리뷰 M1, Task 7).
  try {
    prepareHomeFiles(home, port);
  } catch (err) {
    console.error(
      `홈 폴더를 준비하지 못했습니다(${err.code ?? err.message}): ${home}`,
    );
    process.exitCode = 1;
    return;
  }

  // 두 번째 재확인(F8, Fix round 1): `prepareHomeFiles`의 여러 파일 I/O를
  // 거치는 동안에도 settings.json이 바뀌지 않았는지, 쓰기(백업 포함) 바로
  // 직전에 다시 비교한다 — 이 재확인과 아래 쓰기 사이에는 다른 I/O를 두지
  // 않는다. 실패하면 첫 재확인과 같은 메시지·종료 코드로 멈춘다(이때 홈 폴더
  // 파일은 남아도 해가 없다 — `--purge`로 지울 수 있다).
  if (
    !snapshotsEqual(
      settingsSnapshotBeforeConfirm,
      readFileBytesIfExists(settingsPath),
    )
  ) {
    console.error(
      "확인하는 동안 settings.json이 바뀌었습니다. 다시 실행하세요.",
    );
    process.exitCode = 1;
    return;
  }

  try {
    backupIfMissing(settingsPath);
    writeSettingsAtomic(resolveWriteTarget(settingsPath), nextSettings);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }

  console.log(
    "설치했습니다. Node 위치가 바뀌면 다시 실행하세요. 서버는 pnpm dev로 켭니다.",
  );
}

main();
