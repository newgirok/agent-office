/**
 * 배율 — 설계 §3.7. 기기 픽셀(backing store) 기준 가장 큰 정수 배율(1×·2×·3×…).
 * Windows 125%·150% 같은 분수 CSS 배율에서도 기기 픽셀 단위로는 정수가 되어
 * 픽셀아트가 번지지 않는다. `cssWidth`·`cssHeight`는 그 정수 배율이 실제로 쓰는
 * CSS 크기(기기 픽셀 크기 / dpr)로, 창에 들어가는 영역보다 작거나 같다.
 */

import { OFFICE_HEIGHT, OFFICE_WIDTH } from "./office-layout.ts";

export interface ScaleFit {
  readonly scale: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
}

function safeDpr(dpr: number): number {
  return Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
}

export function fitDeviceScale(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
): ScaleFit {
  const d = safeDpr(dpr);
  const fit = Math.min(
    (cssWidth * d) / OFFICE_WIDTH,
    (cssHeight * d) / OFFICE_HEIGHT,
  );
  const scale = Number.isFinite(fit) ? Math.max(1, Math.floor(fit)) : 1;
  return {
    scale,
    cssWidth: (OFFICE_WIDTH * scale) / d,
    cssHeight: (OFFICE_HEIGHT * scale) / d,
  };
}
