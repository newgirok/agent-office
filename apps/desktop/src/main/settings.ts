/**
 * 앱 설정 — 3단계 설계 §3.5·§3.7. `userData/settings.json`에 둔다(파일 읽기·쓰기는 접착).
 * 에이전트 이벤트·말풍선·폴더 이름은 담지 않는다(S6).
 */

export interface Settings {
  notifyWaiting: boolean;
  notifyDone: boolean;
  openAtLogin: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  notifyWaiting: true,
  notifyDone: false,
  openAtLogin: false,
});

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** 파일에서 읽은 값을 설정으로. 틀린 필드는 기본값, 모르는 필드는 버린다. */
export function parseSettings(raw: unknown): Settings {
  const record =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    notifyWaiting: booleanOr(
      record.notifyWaiting,
      DEFAULT_SETTINGS.notifyWaiting,
    ),
    notifyDone: booleanOr(record.notifyDone, DEFAULT_SETTINGS.notifyDone),
    openAtLogin: booleanOr(record.openAtLogin, DEFAULT_SETTINGS.openAtLogin),
  };
}
