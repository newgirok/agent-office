import { describe, expect, it } from "vitest";
import type { Point } from "./office-layout.ts";
import { TILE, ZONE_SLOTS } from "./office-layout.ts";
import { createSeating, createZoneSlots } from "./seating.ts";

function zoneSlotPoint(zone: "library", index: number): Point {
  const point = ZONE_SLOTS[zone][index];
  if (point === undefined) throw new Error("테스트 설정 오류");
  return point;
}

describe("createSeating — 설계 §5.5", () => {
  it("처음 6명은 책상 0~5(본 순서), 7번째는 휴게 0, 11번째는 숨김", () => {
    const seating = createSeating();
    const keys = Array.from({ length: 11 }, (_, i) => `agent-${i}`);
    const seats = keys.map((key) => seating.add(key));

    expect(seats.slice(0, 6)).toEqual(
      Array.from({ length: 6 }, (_, deskId) => ({ kind: "desk", deskId })),
    );
    expect(seats[6]).toEqual({ kind: "lounge", slot: 0 });
    expect(seats[10]).toEqual({ kind: "hidden" });
  });

  it("같은 key를 두 번 add하면 같은 자리를 돌려준다", () => {
    const seating = createSeating();
    const first = seating.add("a");
    const second = seating.add("a");
    expect(second).toEqual(first);
    expect(seating.seatOf("a")).toEqual(first);
  });

  it("책상 key를 remove하면 휴게 공간에서 가장 먼저 온 key가 그 책상으로 올라간다", () => {
    const seating = createSeating();
    const keys = Array.from({ length: 7 }, (_, i) => `agent-${i}`);
    keys.forEach((key) => seating.add(key));
    // agent-0..5는 책상 0..5, agent-6은 휴게 0.

    seating.remove("agent-2");

    expect(seating.promoted()).toEqual(["agent-6"]);
    expect(seating.seatOf("agent-6")).toEqual({ kind: "desk", deskId: 2 });
    expect(seating.promoted()).toEqual([]);
  });
});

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
