/**
 * 앱 모드(Electron) 창 버튼 띠(Window Controls Overlay) 피하기 — Ruling 24.
 *
 * 창 오른쪽 위 버튼 띠는 Windows가 웹 콘텐츠 **위에** 그려 가릴 수 없다 — 말풍선·
 * 이름표가 그 자리와 겹치면 띠 아래로 밀어 낸다. 브라우저 모드·API 미지원이면
 * `controlsOverlayRect`가 `null`을 돌려주고(지금 동작 그대로), `overlay.ts`는
 * `null`일 때 아무것도 밀지 않는다. desktop 쪽 상수(`TITLE_BAR_OVERLAY`)는 쓰지
 * 않는다 — 실제 띠 자리는 `navigator.windowControlsOverlay`가 런타임에 알려 준다
 * (`window-scale-seam.test.ts`와 같은 이유로 desktop↔web을 안 묶는다).
 */

import type { Anchor } from "./overlay-anchor.ts";

/** `.bubble`·`.label`의 CSS 높이(line-height+padding+border, overlay.module.css) —
 * 창 버튼 띠와 겹치는지, 말풍선끼리 겹치는지(`bubble-layout.ts`, 설계 §3.8) 재는
 * 상자 높이로 쓴다. */
export const BUBBLE_BOX_HEIGHT = 22;
const LABEL_BOX_HEIGHT = 15;

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 말풍선·이름표를 띠 아래로 밀 때 남기는 여백(px). */
export const TITLEBAR_AVOID_MARGIN = 4;

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** `at`(정렬 기준점·정렬)·고정 폭·높이로 요소의 가로·세로 범위(Rect)를 만든다.
 * `top`은 요소의 위쪽 끝 y. */
export function boxFromAnchor(
  at: Anchor,
  width: number,
  top: number,
  height: number,
): Rect {
  const x =
    at.align === "start"
      ? at.x
      : at.align === "end"
        ? at.x - width
        : at.x - width / 2;
  return { x, y: top, width, height };
}

/**
 * `box`가 `forbidden`과 겹치면 그 아래(+ 여백)로 민 새 위쪽 y를, 안 겹치거나
 * `forbidden`이 없으면 `box.y` 그대로 돌려준다.
 */
export function avoidTitlebarOverlay(
  box: Rect,
  forbidden: Rect | null,
  margin: number = TITLEBAR_AVOID_MARGIN,
): number {
  if (forbidden === null || !overlaps(box, forbidden)) return box.y;
  return forbidden.y + forbidden.height + margin;
}

/** 말풍선 아래끝(y는 위로 떠 있음 — overlay.module.css `-100%`)이 띠와 겹치면
 * 그 아래로. */
function bubbleHeadY(
  at: Anchor,
  width: number,
  rawHead: number,
  forbidden: Rect | null,
): number {
  const top = rawHead - BUBBLE_BOX_HEIGHT;
  const box = boxFromAnchor(at, width, top, BUBBLE_BOX_HEIGHT);
  return avoidTitlebarOverlay(box, forbidden) + BUBBLE_BOX_HEIGHT;
}

/** 이름표 위끝(y가 그대로 위끝 — 아래로 자람)이 띠와 겹치면 그 아래로. */
function labelFootY(
  at: Anchor,
  width: number,
  rawFoot: number,
  forbidden: Rect | null,
): number {
  const box = boxFromAnchor(at, width, rawFoot, LABEL_BOX_HEIGHT);
  return avoidTitlebarOverlay(box, forbidden);
}

/**
 * `overlay.ts`가 쓰는 상태 보관 — `setForbidden`으로 띠 자리를 받아 두고,
 * `headY`·`footY`가 그걸로 말풍선·이름표를 민다(Ruling 24).
 */
export interface TitlebarAvoider {
  // 함수 타입(프로퍼티)으로 둔다 — 메서드 문법이면 unbound-method 린트가
  // `overlay.ts`의 `setForbidden: titlebar.setForbidden` 참조를 문제 삼는다.
  readonly setForbidden: (rect: Rect | null) => void;
  readonly headY: (at: Anchor, width: number, rawHead: number) => number;
  readonly footY: (at: Anchor, width: number, rawFoot: number) => number;
}

export function createTitlebarAvoider(): TitlebarAvoider {
  let forbidden: Rect | null = null;
  return {
    setForbidden: (rect) => {
      forbidden = rect;
    },
    headY: (at, width, rawHead) => bubbleHeadY(at, width, rawHead, forbidden),
    footY: (at, width, rawFoot) => labelFootY(at, width, rawFoot, forbidden),
  };
}

/** `navigator.windowControlsOverlay`가 구현하는 모양만 — 실제 타입은 `env.d.ts`. */
export interface ControlsOverlaySource {
  readonly visible: boolean;
  getTitlebarAreaRect(): {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

/**
 * 버튼 띠(제목 표시줄 영역 오른쪽, 창 오른쪽 끝까지)를 캔버스(host) 기준 좌표로.
 * `wco`가 없거나 안 보이면, 또는 버튼 자리가 없으면(음수 폭) `null`.
 */
export function controlsOverlayRect(
  wco: ControlsOverlaySource | null | undefined,
  hostRect: { readonly left: number; readonly top: number },
  windowWidth: number,
): Rect | null {
  if (wco === null || wco === undefined || !wco.visible) return null;
  const titlebar = wco.getTitlebarAreaRect();
  const stripX = titlebar.x + titlebar.width;
  const stripWidth = windowWidth - stripX;
  if (!(stripWidth > 0) || !(titlebar.height > 0)) return null;
  return {
    x: stripX - hostRect.left,
    y: titlebar.y - hostRect.top,
    width: stripWidth,
    height: titlebar.height,
  };
}
