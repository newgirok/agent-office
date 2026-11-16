/**
 * 사무실 창 위치·크기 기억 — 3단계 설계 §3.7. `userData/window-state.json`에 둔다(파일
 * 읽기·쓰기는 접착). 단위는 Electron 창 좌표(CSS px = DIP), 크기·위치는 **내용 영역** 기준
 * (`getContentBounds`·`setContentBounds` — Ruling 22). 내용 영역 = 위 제목 표시줄 띠
 * (`TITLE_BAR_HEIGHT`) + 그 아래 사무실 영역.
 */

export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
  alwaysOnTop: boolean;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 제목 표시줄 띠 높이(CSS px = DIP) — Windows 표준 32px(Microsoft Learn "Windows app title
 * bar"). web `app-title-bar.module.css`의 띠 높이와 같은 값이어야 한다(테스트로 묶이지
 * 않음 — web 코드를 main에 번들하지 않으려고 숫자로 복사해 둔 값이라, 둘 중 하나만 바꾸면
 * 어긋난다. 바꿀 때는 양쪽을 함께 고친다).
 */
export const TITLE_BAR_HEIGHT = 32;
/** 저장 파일의 모양 판(version) — 이 값과 다르거나 아예 없으면 이전 판으로 본다. */
export const WINDOW_STATE_VERSION = 2;
/** 기본 사무실 영역 2배(480×288 사무실의 두 배) + 띠 — **CSS px**, OS 배율과 무관. */
export const DEFAULT_SIZE = Object.freeze({
  width: 960,
  height: 576 + TITLE_BAR_HEIGHT,
});
/** 1배 사무실(480×288) + 띠보다 작아지지 않게. */
export const MIN_SIZE = Object.freeze({
  width: 480,
  height: 288 + TITLE_BAR_HEIGHT,
});
/** 기본 위치에서 작업 영역 가장자리와 띄우는 거리. */
export const WINDOW_MARGIN = 16;
/** 이만큼(가로·세로 모두)은 어느 모니터에 보여야 "그 자리에 있다"고 본다 — 끌어올 수 있게. */
const MIN_VISIBLE = 48;

function overlapLength(
  aStart: number,
  aSize: number,
  bStart: number,
  bSize: number,
): number {
  return Math.min(aStart + aSize, bStart + bSize) - Math.max(aStart, bStart);
}

function isVisibleOn(bounds: Rect, display: Rect): boolean {
  const visibleWidth = overlapLength(
    bounds.x,
    bounds.width,
    display.x,
    display.width,
  );
  const visibleHeight = overlapLength(
    bounds.y,
    bounds.height,
    display.y,
    display.height,
  );
  return (
    visibleWidth >= Math.min(MIN_VISIBLE, bounds.width) &&
    visibleHeight >= Math.min(MIN_VISIBLE, bounds.height)
  );
}

/** 주 모니터 — 작업 영역(CSS px). */
export interface PrimaryDisplay {
  workArea: Rect;
}

function atLeastMin(
  width: number,
  height: number,
): { width: number; height: number } {
  return {
    width: Math.max(MIN_SIZE.width, width),
    height: Math.max(MIN_SIZE.height, height),
  };
}

/** 파일에서 읽은 저장값 — `legacy: true`면 OS 배율에 따라 기기 픽셀 기준으로 저장된 이전 판. */
export interface SavedWindowState extends WindowState {
  readonly legacy: boolean;
}

/**
 * 저장값을 지금 모니터 배치에 맞춰 돌려준다. 저장값이 없거나 어느 모니터에도 충분히 보이지
 * 않으면(모니터를 뗐음 등) 주 작업 영역 오른쪽 아래로 옮기고, 크기는 작업 영역 안으로 줄인다.
 * 저장값이 없을 때 크기는 `DEFAULT_SIZE`(최소 480×320).
 *
 * 이전 판(`legacy: true`) 저장값은 OS 배율에 따라 기기 픽셀 기준으로 저장돼, 250% 배율에서는
 * 480×320처럼 작게 적혀 있을 수 있다. 그 값이 `DEFAULT_SIZE`보다 작으면 저장값이 없을 때처럼
 * 다루고(`alwaysOnTop`만 유지), 그 밖은 지금 판과 같은 규칙을 그대로 쓴다.
 */
export function restoreBounds(
  saved: SavedWindowState | null,
  displays: readonly Rect[],
  primary: PrimaryDisplay,
): WindowState {
  const area = primary.workArea;
  const alwaysOnTop = saved?.alwaysOnTop ?? false;
  const discardLegacy =
    saved !== null &&
    saved.legacy &&
    (saved.width < DEFAULT_SIZE.width || saved.height < DEFAULT_SIZE.height);
  const effective = saved !== null && !discardLegacy ? saved : null;

  if (effective !== null) {
    const bounds = {
      x: effective.x,
      y: effective.y,
      ...atLeastMin(effective.width, effective.height),
    };
    if (displays.some((display) => isVisibleOn(bounds, display))) {
      return { ...bounds, alwaysOnTop };
    }
  }

  const wanted = effective ?? DEFAULT_SIZE;
  const { width, height } = atLeastMin(
    Math.min(wanted.width, area.width),
    Math.min(wanted.height, area.height),
  );
  return {
    x: Math.max(area.x, area.x + area.width - width - WINDOW_MARGIN),
    y: Math.max(area.y, area.y + area.height - height - WINDOW_MARGIN),
    width,
    height,
    alwaysOnTop,
  };
}

function isInteger(value: unknown): value is number {
  return Number.isSafeInteger(value);
}

/** 파일에 쓰는 모양 — 띠 높이(`titleBar`)·저장 판(`version`)을 같이 적어 둔다. */
export type WindowStateFile = WindowState & {
  titleBar: number;
  version: number;
};

export function windowStateFile(state: WindowState): WindowStateFile {
  return {
    ...state,
    titleBar: TITLE_BAR_HEIGHT,
    version: WINDOW_STATE_VERSION,
  };
}

/**
 * 파일에서 읽은 값. 모양이 하나라도 틀리면 `null`(기본 위치로). `titleBar`가 없으면 띠가
 * 없던 이전 저장값(창 = 사무실)이라 0으로 본다 — 높이에서 저장 때 띠를 빼고 지금 띠를 더해
 * 사무실 영역을 그대로 복원한다(x·y는 그대로). `version`이 없으면 이전 판(`legacy: true`),
 * 지금 판(`WINDOW_STATE_VERSION`)과 같은 정수면 `legacy: false`, 그 밖의 값이면 `null`.
 */
export function parseWindowState(raw: unknown): SavedWindowState | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const { x, y, width, height, alwaysOnTop, titleBar, version } = raw as Record<
    string,
    unknown
  >;
  const savedBar = titleBar === undefined ? 0 : titleBar;
  if (
    !isInteger(x) ||
    !isInteger(y) ||
    !isInteger(width) ||
    !isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    typeof alwaysOnTop !== "boolean" ||
    !isInteger(savedBar) ||
    savedBar < 0 ||
    savedBar >= height
  ) {
    return null;
  }
  let legacy: boolean;
  if (version === undefined) {
    legacy = true;
  } else if (isInteger(version) && version === WINDOW_STATE_VERSION) {
    legacy = false;
  } else {
    return null;
  }
  return {
    x,
    y,
    width,
    height: height - savedBar + TITLE_BAR_HEIGHT,
    alwaysOnTop,
    legacy,
  };
}
