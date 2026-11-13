import { describe, expect, it } from "vitest";
import { BASE_PALETTE } from "./palette.ts";

describe("BASE_PALETTE", () => {
  it("32색 이하, 모두 #rrggbb", () => {
    const colors = Object.values(BASE_PALETTE);
    expect(colors.length).toBeLessThanOrEqual(32);
    for (const color of colors) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("기다림 노랑 J는 #ffd23f", () => {
    expect(BASE_PALETTE.J).toBe("#ffd23f");
  });
});
