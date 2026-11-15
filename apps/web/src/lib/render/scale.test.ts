import { describe, expect, it } from "vitest";
import { fitDeviceScale } from "./scale.ts";

describe("fitDeviceScale — 사무실 480×288 기준", () => {
  it.each([
    [960, 576, 1, 2, 960, 576],
    [960, 576, 1.25, 2, 768, 460.8],
    [480, 288, 1, 1, 480, 288],
    [1440, 864, 1, 3, 1440, 864],
    [100, 100, 2, 1, 240, 144],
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
    expect(fitDeviceScale(480, 288, 0)).toEqual({
      scale: 1,
      cssWidth: 480,
      cssHeight: 288,
    });
    expect(fitDeviceScale(480, 288, Number.NaN)).toEqual({
      scale: 1,
      cssWidth: 480,
      cssHeight: 288,
    });
  });

  it("크기가 숫자가 아니거나 0 이하이면 최소 배율 1", () => {
    expect(fitDeviceScale(Number.NaN, 576, 1).scale).toBe(1);
    expect(fitDeviceScale(0, 0, 1).scale).toBe(1);
    expect(fitDeviceScale(-500, 900, 1).scale).toBe(1);
  });
});
