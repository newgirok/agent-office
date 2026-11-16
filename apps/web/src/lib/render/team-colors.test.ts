import { describe, expect, it } from "vitest";
import { TEAM_COLORS, teamColorOf, zoneOfDesk } from "./team-colors.ts";

const STATUS_COLORS = ["#ffd23f", "#c2413a", "#4e7447"];

describe("TEAM_COLORS", () => {
  it("구역 수만큼 있고, 강조색·깔개색이 서로 다르며 상태색과 겹치지 않는다", () => {
    expect(TEAM_COLORS).toHaveLength(4);
    const accents = TEAM_COLORS.map((c) => c.accent);
    const rugs = TEAM_COLORS.map((c) => c.rug);
    expect(new Set(accents).size).toBe(4);
    expect(new Set(rugs).size).toBe(4);
    for (const accent of accents) expect(STATUS_COLORS).not.toContain(accent);
    for (const rug of rugs) expect(STATUS_COLORS).not.toContain(rug);
  });
});

describe("zoneOfDesk", () => {
  it("책상 id → 구역, 책상이 없거나 모르면 null", () => {
    expect(zoneOfDesk(0)).toBe(0);
    expect(zoneOfDesk(7)).toBe(1);
    expect(zoneOfDesk(23)).toBe(3);
    expect(zoneOfDesk(null)).toBeNull();
    expect(zoneOfDesk(99)).toBeNull();
  });
});

describe("teamColorOf", () => {
  it("구역 → 팀 색, 구역이 없거나 모르면 null", () => {
    expect(teamColorOf(0)).toEqual(TEAM_COLORS[0]);
    expect(teamColorOf(4)).toBeNull();
    expect(teamColorOf(null)).toBeNull();
  });
});
