import { expect, it } from "vitest";
import { MAX_RENDER_PIXELS, renderPixelRatio } from "./pixel-budget.ts";

it("기본 창(960×576)은 지금과 같이 dpr 2.5에서 2로 묶인다", () => {
  expect(renderPixelRatio(960, 576, 2.5)).toBe(2);
});

it("기본 창에서 dpr 1은 그대로 1이다", () => {
  expect(renderPixelRatio(960, 576, 1)).toBe(1);
});

it("최대화(1395×797, dpr 2.5)는 예산에 맞춰 2보다 작게 줄인다", () => {
  const w = 1395;
  const h = 797;
  const expected = Math.sqrt(MAX_RENDER_PIXELS / (w * h));
  const ratio = renderPixelRatio(w, h, 2.5);
  expect(ratio).toBeCloseTo(expected, 9);
  expect(w * h * ratio * ratio).toBeLessThanOrEqual(MAX_RENDER_PIXELS + 1e-6);
});

it("아주 큰 창(3840×2160)에서 dpr 1은 1 밑으로 안 내려간다", () => {
  expect(renderPixelRatio(3840, 2160, 1)).toBe(1);
});

it("아주 큰 창에서 dpr 0.75는 그대로 0.75다", () => {
  expect(renderPixelRatio(3840, 2160, 0.75)).toBe(0.75);
});

it("작은 창(480×288)에서 dpr 3은 상한 2로 묶인다", () => {
  expect(renderPixelRatio(480, 288, 3)).toBe(2);
});

it("NaN·0 입력에서도 유한한 1을 돌려준다", () => {
  expect(renderPixelRatio(Number.NaN, 0, Number.NaN)).toBe(1);
});

it("결과는 늘 유한하고 양수다", () => {
  const cases: [number, number, number][] = [
    [0, 0, 0],
    [Number.NaN, Number.NaN, Number.NaN],
    [Number.POSITIVE_INFINITY, 100, 2],
    [100, Number.POSITIVE_INFINITY, 2],
    [100, 100, Number.POSITIVE_INFINITY],
    [-100, -100, -2],
  ];
  for (const [w, h, dpr] of cases) {
    const ratio = renderPixelRatio(w, h, dpr);
    expect(Number.isFinite(ratio)).toBe(true);
    expect(ratio).toBeGreaterThan(0);
  }
});
