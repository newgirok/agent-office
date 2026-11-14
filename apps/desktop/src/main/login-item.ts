/**
 * 로그인 시 시작 — 시작 때 저장된 설정과 OS 값을 맞춘다(컨트롤러 결정 Ruling 21). 순수 함수만
 * (Electron 없음) — 접착은 `index.ts`.
 *
 * OS 값이 이긴다: 사용자가 작업 관리자·Windows 설정에서 바꿨거나 저장이 실패했어도 트레이
 * 체크가 실제와 같게. Electron의 `openAtLogin`은 Run 값이 **지금 실행 파일 경로**와 같을 때만
 * true다. 켜져 있으면 다시 등록해 Run 값을 지금 형식으로 고쳐 쓰되, `enabled`(작업 관리자의
 * 사용 안 함)는 지금 값을 그대로 넘긴다 — 기본값 true로 다시 쓰면 사용자가 꺼 둔 것이 켜진다.
 */

import type { Settings } from "./settings.ts";

/** OS 쪽 값 — `app.getLoginItemSettings()`의 `openAtLogin`과 이 앱 항목의 `enabled`. */
export interface OsLoginItem {
  openAtLogin: boolean;
  enabled: boolean;
}

export interface LoginItemPlan {
  settings: Settings;
  /** 설정 파일을 고쳐 써야 하는지(저장값과 OS 값이 달랐음). */
  save: boolean;
  /** 다시 등록할 때 넘길 값 — 꺼져 있으면 `null`(등록하지 않음). */
  reRegister: { enabled: boolean } | null;
}

export function planLoginItemAtStart(
  saved: Settings,
  os: OsLoginItem,
): LoginItemPlan {
  return {
    settings: { ...saved, openAtLogin: os.openAtLogin },
    save: saved.openAtLogin !== os.openAtLogin,
    reRegister: os.openAtLogin ? { enabled: os.enabled } : null,
  };
}
