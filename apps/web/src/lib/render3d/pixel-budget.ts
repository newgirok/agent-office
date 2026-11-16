/**
 * 그리는 픽셀 예산 — 기기 픽셀 비율을 올리되, 창을 최대화해 넓어진 만큼 그리는
 * 픽셀 수가 늘지 않게 묶는다(three를 모른다). Task 9 측정(이 PC 250%, 설치판):
 * 기본 창(960×576, dpr 2) GPU3D 12.1% — 그려지는 픽셀 2.2M개. 최대화(dpr 2)는
 * 21.1% — 4.45M개. `MAX_RENDER_PIXELS`는 기본 사무실 960×576을 비율 2로 그린
 * 면적(960×576×2² ≈ 2.2M px)을 그대로 상한으로 둔다.
 */

export const MAX_PIXEL_RATIO = 2;
export const MAX_RENDER_PIXELS = 960 * 576 * 4;

function safe(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** 창 CSS 크기·기기 픽셀 비율에서 실제로 쓸 픽셀 비율 — 그리는 픽셀 수가 예산을 넘지 않게. */
export function renderPixelRatio(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
): number {
  const w = safe(cssWidth);
  const h = safe(cssHeight);
  const cap = Math.min(safe(dpr), MAX_PIXEL_RATIO);
  const budget = Math.sqrt(MAX_RENDER_PIXELS / (w * h));
  return Math.max(Math.min(cap, budget), Math.min(cap, 1));
}
