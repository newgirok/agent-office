import { describe, expect, it } from "vitest";
import { fitDeviceScale } from "./scale.ts";

describe("fitDeviceScale", () => {
  it.each([
    [640, 384, 1, 2, 640, 384],
    [640, 384, 1.25, 2, 512, 307.2],
    [800, 480, 1.25, 3, 768, 460.8],
    [960, 576, 1.5, 4, 853.3333333333334, 512],
    [100, 100, 2, 1, 160, 96],
  ])(
    "(%i, %i, dpr %p) → 배율 %i, css %p×%p",
    (cssWidth, cssHeight, dpr, scale, outWidth, outHeight) => {
      const fit = fitDeviceScale(cssWidth, cssHeight, dpr);
      expect(fit.scale).toBe(scale);
      expect(fit.cssWidth).toBeCloseTo(outWidth, 5);
      expect(fit.cssHeight).toBeCloseTo(outHeight, 5);
    },
  );

  it("dpr이 0·NaN이면 1로 다룬다", () => {
    expect(fitDeviceScale(640, 384, 0)).toEqual({
      scale: 2,
      cssWidth: 640,
      cssHeight: 384,
    });
    expect(fitDeviceScale(640, 384, Number.NaN)).toEqual({
      scale: 2,
      cssWidth: 640,
      cssHeight: 384,
    });
  });

  it("크기가 숫자가 아니거나 0 이하이면 최소 배율 1", () => {
    expect(fitDeviceScale(Number.NaN, 576, 1).scale).toBe(1);
    expect(fitDeviceScale(0, 0, 1).scale).toBe(1);
    expect(fitDeviceScale(-500, 900, 1).scale).toBe(1);
  });
});
