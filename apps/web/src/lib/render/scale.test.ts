import { describe, expect, it } from "vitest";
import { fitScale } from "./scale.ts";

describe("fitScale", () => {
  it.each([
    [320, 192, 1],
    [959, 576, 2],
    [960, 576, 3],
    [100, 100, 1],
    [2000, 400, 2],
  ])("(%i, %i) → %i배", (width, height, expected) => {
    expect(fitScale(width, height)).toBe(expected);
  });

  it("크기가 숫자가 아니거나 0 이하이면 1배", () => {
    expect(fitScale(Number.NaN, 576)).toBe(1);
    expect(fitScale(0, 0)).toBe(1);
    expect(fitScale(-500, 900)).toBe(1);
  });
});
