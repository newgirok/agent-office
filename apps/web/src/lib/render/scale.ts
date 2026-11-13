/**
 * 배율 — 설계 §5.7. 창에 들어가는 가장 큰 정수 배율(1×·2×·3×…).
 * 창이 1×보다 작으면 1×로 두고 넘치는 부분은 스크롤한다.
 */

import { OFFICE_HEIGHT, OFFICE_WIDTH } from "./office-layout.ts";

export function fitScale(viewWidth: number, viewHeight: number): number {
  const fit = Math.floor(
    Math.min(viewWidth / OFFICE_WIDTH, viewHeight / OFFICE_HEIGHT),
  );
  return Number.isFinite(fit) ? Math.max(1, fit) : 1;
}
