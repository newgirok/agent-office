// hook 제거기 — 설계 §4.2 "설치·제거기". `pnpm hooks:uninstall`로 돈다.
// 순수 JS, 의존성 없음. 이 출력은 사용자의 터미널용이라 stdout·stderr를 쓴다.
//
// 사용자의 실제 ~/.claude/settings.json·~/.agent-office/를 건드리는 일은
// 승인 필수 영역이라, 테스트·자동화는 반드시 AGENT_OFFICE_CLAUDE_SETTINGS·
// AGENT_OFFICE_HOME을 임시 경로로 지정해서만 이 스크립트를 실행한다.

import { rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import {
  backupIfMissing,
  confirm,
  diffEvents,
  isHomeSafeToPurge,
  readSettingsRaw,
  resolveHome,
  resolveSettingsPath,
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
    console.log(`--purge: 홈 폴더를 지웁니다: ${home}`);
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

  const readResult = readSettingsRaw(settingsPath);
  if (readResult.parseError) {
    console.error(
      `settings.json을 읽을 수 없습니다(JSON 파싱 실패, 손대지 않습니다): ${settingsPath}`,
    );
    process.exitCode = 1;
    return;
  }
  const settings = readResult.settings;
  const nextSettings = uninstallNextSettings(settings, hookPathForArgs);
  const changedEvents = diffEvents(settings.hooks, nextSettings.hooks);

  printPlan(settingsPath, changedEvents, purge, home);

  if (purge && !isHomeSafeToPurge(home, env)) {
    console.error(`안전하지 않은 홈 폴더라 --purge를 거절합니다: ${home}`);
    process.exitCode = 1;
    return;
  }

  if (!yes) {
    const ok = await confirm("계속할까요? (y/N) ");
    if (!ok) {
      console.log("제거를 취소했습니다.");
      return;
    }
  }

  if (readResult.exists && changedEvents.length > 0) {
    backupIfMissing(settingsPath);
    writeSettingsAtomic(settingsPath, nextSettings);
  }

  if (purge) {
    rmSync(home, { recursive: true, force: true });
  }

  console.log("제거했습니다.");
}

main();
