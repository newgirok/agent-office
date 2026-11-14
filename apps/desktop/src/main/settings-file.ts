/**
 * 설정 파일·로그인 항목 접착 — `userData/settings.json` 읽기·쓰기와 시작 때 OS 로그인 항목
 * 맞추기. 단위 테스트 없음(판단은 순수 모듈 `settings.ts`·`login-item.ts`에).
 *
 * 시작 뒤 설정은 트레이가 메모리에 하나만 들고 있고(`tray.ts`), 이 파일은 시작 때 한 번 읽고
 * 바뀔 때 저장만 한다.
 */

import { app } from "electron";
import { join } from "node:path";
import { readJsonFile, writeJsonFileAtomic } from "./json-file.ts";
import { planLoginItemAtStart } from "./login-item.ts";
import { parseSettings, type Settings } from "./settings.ts";

function settingsPath(): string {
  return join(app.getPath("userData"), "settings.json");
}

export function saveSettingsFile(settings: Settings): void {
  try {
    writeJsonFileAtomic(settingsPath(), settings);
  } catch {
    console.error("설정을 저장하지 못했어요");
  }
}

/**
 * 시작 때 설정 — 로그인 시 시작은 OS 값을 따르고(다르면 파일도 고침), 켜져 있으면 다시
 * 등록한다. `appId`는 `app.setAppUserModelId`에 준 값 — Electron이 Run 값 이름으로 쓴다.
 */
export function loadInitialSettings(appId: string): Settings {
  const login = app.getLoginItemSettings();
  // Run 값 자리는 HKCU(`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
  const entry = login.launchItems.find(
    (item) => item.name === appId && item.scope === "user",
  );
  const plan = planLoginItemAtStart(
    parseSettings(readJsonFile(settingsPath())),
    { openAtLogin: login.openAtLogin, enabled: entry?.enabled ?? true },
  );
  if (plan.save) {
    saveSettingsFile(plan.settings);
  }
  if (plan.reRegister !== null) {
    app.setLoginItemSettings({
      openAtLogin: true,
      enabled: plan.reRegister.enabled,
    });
  }
  return plan.settings;
}
