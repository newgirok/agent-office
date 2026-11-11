// hook 제거기 — 설계 §4.2 "설치·제거기". `pnpm hooks:uninstall`로 돈다.
// 순수 JS, 의존성 없음. 이 출력은 사용자의 터미널용이라 stdout·stderr를 쓴다.
//
// 사용자의 실제 ~/.claude/settings.json·~/.agent-office/를 건드리는 일은
// 승인 필수 영역이라, 테스트·자동화는 반드시 AGENT_OFFICE_CLAUDE_SETTINGS·
// AGENT_OFFICE_HOME을 임시 경로로 지정해서만 이 스크립트를 실행한다.

import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  backupIfMissing,
  canPurgeHome,
  confirm,
  diffEvents,
  isValidHooksStructure,
  purgeManagedHome,
  readFileBytesIfExists,
  readSettingsOnce,
  resolveHome,
  resolveSettingsPath,
  resolveWriteTarget,
  snapshotsEqual,
  toPosixPath,
  uninstallNextSettings,
  writeSettingsAtomic,
} from "./hook-settings.mjs";

function printPlan(settingsPath, changedEvents, purge, home) {
  console.log(`settings.json에서 핸들러를 제거합니다: ${settingsPath}`);
  if (changedEvents.length === 0) {
    console.log("바뀌는 이벤트가 없습니다(이미 설치되어 있지 않음).");
  } else {
    console.log("바뀌는 이벤트:");
    for (const event of changedEvents) {
      console.log(`  - ${event}`);
    }
  }
  if (purge) {
    console.log(
      `--purge: 설치기가 만든 폴더라면(표시 파일이 있으면) 아는 파일만 지웁니다: ${home}`,
    );
  }
}

async function main() {
  const env = process.env;
  const argv = process.argv.slice(2);
  const yes = argv.includes("--yes");
  const purge = argv.includes("--purge");

  const home = resolveHome(env, homedir());
  const settingsPath = resolveSettingsPath(env, homedir());
  const hookPathForArgs = toPosixPath(resolve(join(home, "hook.mjs")));

  if (purge) {
    const safe = canPurgeHome(home, {
      homeDir: homedir(),
      settingsDir: dirname(resolve(settingsPath)),
      cwd: process.cwd(),
    });
    if (!safe) {
      console.error(`안전하지 않은 홈 폴더라 --purge를 거절합니다: ${home}`);
      process.exitCode = 1;
      return;
    }
  }

  // 한 번만 읽어 파싱 결과와(재확인용) 바이트 스냅샷을 함께 만든다. F8: 사용자
  // 확인을 기다리는 동안 다른 프로세스가 settings.json을 바꾼 뒤에 우리가 그
  // 변경을 덮어쓰지 않도록, 쓰기 직전에 다시 비교할 스냅샷을 여기서 떠 둔다.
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

  const nextSettings = uninstallNextSettings(settings, hookPathForArgs);
  const allEventNames = Array.from(
    new Set([
      ...Object.keys(settings.hooks ?? {}),
      ...Object.keys(nextSettings.hooks ?? {}),
    ]),
  );
  const changedEvents = diffEvents(
    settings.hooks,
    nextSettings.hooks,
    allEventNames,
  );

  printPlan(settingsPath, changedEvents, purge, home);

  if (!yes) {
    const ok = await confirm("계속할까요? (y/N) ");
    if (!ok) {
      console.log("제거를 취소했습니다.");
      return;
    }
  }

  if (readResult.exists && changedEvents.length > 0) {
    // F8: 쓰기 직전에 다시 읽어, 확인을 기다리는 동안 settings.json이 바뀌었으면
    // (다른 설치기·에디터 등) 쓰지 않고 중단한다.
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
  }

  if (purge) {
    const result = purgeManagedHome(home);
    if (result.status === "not-managed") {
      console.error(
        `이 폴더는 설치기가 만든 폴더가 아니라 지우지 않습니다: ${home}`,
      );
      process.exitCode = 1;
      return;
    }
    if (result.status === "left-behind") {
      console.error(`다른 파일이 있어 폴더는 남겼습니다: ${home}`);
      process.exitCode = 1;
      return;
    }
    if (result.status === "nothing-to-remove") {
      console.log("지울 것이 없었습니다.");
      return;
    }
  }

  console.log("제거했습니다.");
}

main();
