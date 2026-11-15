import { describe, expect, it } from "vitest";
import type { Point } from "./office-layout.ts";
import { TILE, ZONE_SLOTS } from "./office-layout.ts";
import { createZoneSlots } from "./zone-slots.ts";

function zoneSlotPoint(zone: "library", index: number): Point {
  const point = ZONE_SLOTS[zone][index];
  if (point === undefined) throw new Error("테스트 설정 오류");
  return point;
}

describe("createZoneSlots — 설계 §5.2 끝(같은 자리에 여럿)", () => {
  it("library 3칸을 세 key가 claim하면 서로 다른 점 3개", () => {
    const zoneSlots = createZoneSlots();
    const points = ["a", "b", "c"].map((key) =>
      zoneSlots.claim("library", key),
    );
    expect(points).toEqual(ZONE_SLOTS.library);
  });

  it("4번째 claim은 첫 칸에서 x+8(반 타일)", () => {
    const zoneSlots = createZoneSlots();
    ["a", "b", "c"].forEach((key) => zoneSlots.claim("library", key));
    const overflow = zoneSlots.claim("library", "d");
    const first = zoneSlotPoint("library", 0);
    expect(overflow).toEqual({ x: first.x + TILE / 2, y: first.y });
  });

  it("release 뒤 다시 claim하면 풀린 칸을 재사용한다", () => {
    const zoneSlots = createZoneSlots();
    ["a", "b", "c"].forEach((key) => zoneSlots.claim("library", key));
    zoneSlots.release("b");
    const reused = zoneSlots.claim("library", "d");
    expect(reused).toEqual(zoneSlotPoint("library", 1));
  });
});
