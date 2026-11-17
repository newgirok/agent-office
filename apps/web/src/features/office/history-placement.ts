/**
 * 기록 창 자리 계산 — Task B3. 누른 자리(`at`)의 오른쪽(`+16`)을 먼저 시도하고, 거기
 * 넘치면 왼쪽(`-16 - width`), 둘 다 영역 안에 안 들면 안쪽 여백(8px)으로 민다. 위아래는
 * `at.y - 8`에서 시작해 영역 아래로 넘치면 위로, 위로 넘치면 안쪽 여백으로 민다. 순수 함수
 * (DOM을 보지 않는다) — office-view가 측정한 패널 크기·사무실 영역 크기를 그대로 받는다.
 */

import type { ScreenPoint } from "../../lib/render/view-fit.ts";

/** 기록 창 폭 상한 — 실제 폭은 `min(HISTORY_PANEL_MAX_WIDTH, 사무실 폭 − 16px)`(CSS에서 적용). */
export const HISTORY_PANEL_MAX_WIDTH = 288;

const MARGIN = 8;
const SIDE_GAP = 16;

function fits(start: number, size: number, areaSize: number): boolean {
  return start >= MARGIN && start + size <= areaSize - MARGIN;
}

/** 가로 — 오른쪽 → 왼쪽 → 안쪽 여백(8px) 차례로 시도. */
function placeX(x: number, width: number, areaWidth: number): number {
  const right = x + SIDE_GAP;
  if (fits(right, width, areaWidth)) return right;
  const left = x - SIDE_GAP - width;
  if (fits(left, width, areaWidth)) return left;
  return MARGIN;
}

/** 세로 — `y − 8`에서 시작해 아래로 넘치면 위로 밀고, 그래도(또는 애초에) 위로
 * 넘치면 안쪽 여백(8px)으로 민다. */
function placeY(y: number, height: number, areaHeight: number): number {
  const top = y - MARGIN;
  if (top < MARGIN) return MARGIN;
  if (top + height > areaHeight - MARGIN) {
    const pushedUp = areaHeight - MARGIN - height;
    return pushedUp < MARGIN ? MARGIN : pushedUp;
  }
  return top;
}

export function placeHistoryPanel(
  at: ScreenPoint,
  panel: { width: number; height: number },
  area: { width: number; height: number },
): ScreenPoint {
  return {
    x: placeX(at.x, panel.width, area.width),
    y: placeY(at.y, panel.height, area.height),
  };
}
