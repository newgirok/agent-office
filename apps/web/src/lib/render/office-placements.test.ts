import { describe, expect, it } from "vitest";
import { OFFICE_HEIGHT, OFFICE_WIDTH } from "./office-layout.ts";
import { PLACEMENTS } from "./office-placements.ts";
import { OFFICE_SPRITES } from "./sprites/office-sprites.ts";

describe("PLACEMENTS — 설계 §3.4 좌표 표", () => {
  it("모든 그림 이름이 OFFICE_SPRITES에 있고 사무실(480×288) 안에 들어간다", () => {
    for (const placement of PLACEMENTS) {
      const def = OFFICE_SPRITES[placement.sprite];
      expect(def, placement.sprite).toBeDefined();
      if (def === undefined) continue;
      expect(placement.x).toBeGreaterThanOrEqual(0);
      expect(placement.y).toBeGreaterThanOrEqual(0);
      expect(placement.x + def.width).toBeLessThanOrEqual(OFFICE_WIDTH);
      expect(placement.y + def.height).toBeLessThanOrEqual(OFFICE_HEIGHT);
    }
  });

  it("리드 의자·팻말 각 4개(구역마다 하나), 팀 넘침 판 1개", () => {
    const count = (sprite: string): number =>
      PLACEMENTS.filter((p) => p.sprite === sprite).length;
    expect(count("chair-lead")).toBe(4);
    expect(count("zone-sign")).toBe(4);
    expect(count("team-overflow")).toBe(1);
  });
});
