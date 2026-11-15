/**
 * 책상 밖 구역(자료실 등)의 서는 칸 — 설계 §5.2 끝(같은 자리에 여럿).
 *
 * 구역마다 둔 서는 칸을 먼저 온 순서로 쓰고, 칸이 다 차면 첫 칸 옆(반 타일)에
 * 겹쳐 세운다. 책상·쉼 칸(`team-seating.ts`·`rest.ts`)과 달리 팀·자리 배정과
 * 무관하게, 보이는 캐릭터라면 누구나 쓴다(`team-seating`이 보이기·숨기기를 정한 뒤).
 */

import type { Point, ZoneName } from "./office-layout.ts";
import { DOOR, TILE, ZONE_SLOTS } from "./office-layout.ts";

export interface ZoneSlots {
  claim(zone: ZoneName, key: string): Point;
  release(key: string): void;
}

type ZoneAssignment =
  | { readonly kind: "slot"; readonly zone: ZoneName; readonly index: number }
  | { readonly kind: "overflow"; readonly zone: ZoneName };

function firstFreeIndex(slots: readonly (string | null)[]): number {
  return slots.findIndex((occupant) => occupant === null);
}

export function createZoneSlots(): ZoneSlots {
  const occupantsByZone = new Map<ZoneName, (string | null)[]>();
  const assignments = new Map<string, ZoneAssignment>();

  function slotsFor(zone: ZoneName): (string | null)[] {
    const existing = occupantsByZone.get(zone);
    if (existing !== undefined) return existing;
    const created = new Array<string | null>(ZONE_SLOTS[zone].length).fill(
      null,
    );
    occupantsByZone.set(zone, created);
    return created;
  }

  // index는 항상 slotsFor(zone)과 같은 길이 안에서 쓰이므로 비어 있을 수
  // 없지만, 그리는 쪽이 던지지 않도록 첫 칸 → DOOR로 안전하게 물러난다.
  function slotPoint(zone: ZoneName, index: number): Point {
    const slots = ZONE_SLOTS[zone];
    return slots[index] ?? slots[0] ?? DOOR;
  }

  return {
    claim(zone, key) {
      const slots = slotsFor(zone);
      const freeIndex = firstFreeIndex(slots);
      if (freeIndex !== -1) {
        slots[freeIndex] = key;
        assignments.set(key, { kind: "slot", zone, index: freeIndex });
        return slotPoint(zone, freeIndex);
      }

      assignments.set(key, { kind: "overflow", zone });
      const first = slotPoint(zone, 0);
      return { x: first.x + TILE / 2, y: first.y };
    },

    release(key) {
      const assignment = assignments.get(key);
      if (assignment === undefined) return;
      assignments.delete(key);
      if (assignment.kind === "slot") {
        slotsFor(assignment.zone)[assignment.index] = null;
      }
    },
  };
}
