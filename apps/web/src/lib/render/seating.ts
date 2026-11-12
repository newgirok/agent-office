/**
 * 책상·구역 칸 배정 — 설계 §5.5(책상)·§5.2 끝(같은 자리에 여럿).
 *
 * `Seating`: 처음 본 순서로 빈 책상 6개 → 휴게 공간 4칸 → 그 너머는 `hidden`
 * (그리지 않음). 책상 key가 사라지면 휴게 공간에서 가장 먼저 온 key를 그
 * 책상으로 올린다(`promoted()`가 Task 5에 알려 줘서 걷게 한다).
 *
 * `ZoneSlots`: 책상 밖 구역(자료실 등)마다 둔 서는 칸을 먼저 온 순서로 쓰고,
 * 칸이 다 차면 첫 칸 옆(반 타일)에 겹쳐 세운다.
 */

import type { Point, ZoneName } from "./office-layout.ts";
import { TILE, ZONE_SLOTS } from "./office-layout.ts";

export type Seat =
  | { readonly kind: "desk"; readonly deskId: number }
  | { readonly kind: "lounge"; readonly slot: number }
  | { readonly kind: "hidden" };

export interface Seating {
  seatOf(key: string): Seat;
  add(key: string): Seat;
  remove(key: string): void;
  promoted(): readonly string[];
}

const DESK_COUNT = 6;
const LOUNGE_COUNT = 4;

function firstFreeIndex(slots: readonly (string | null)[]): number {
  return slots.findIndex((occupant) => occupant === null);
}

export function createSeating(): Seating {
  const desks = new Array<string | null>(DESK_COUNT).fill(null);
  const lounge = new Array<string | null>(LOUNGE_COUNT).fill(null);
  const seats = new Map<string, Seat>();
  let promotedSinceLast: string[] = [];

  return {
    seatOf(key) {
      const seat = seats.get(key);
      if (seat === undefined) throw new Error(`자리가 없는 key: ${key}`);
      return seat;
    },

    add(key) {
      const existing = seats.get(key);
      if (existing !== undefined) return existing;

      const deskId = firstFreeIndex(desks);
      if (deskId !== -1) {
        desks[deskId] = key;
        const seat: Seat = { kind: "desk", deskId };
        seats.set(key, seat);
        return seat;
      }

      const slot = firstFreeIndex(lounge);
      if (slot !== -1) {
        lounge[slot] = key;
        const seat: Seat = { kind: "lounge", slot };
        seats.set(key, seat);
        return seat;
      }

      const seat: Seat = { kind: "hidden" };
      seats.set(key, seat);
      return seat;
    },

    remove(key) {
      const seat = seats.get(key);
      if (seat === undefined) return;
      seats.delete(key);

      if (seat.kind === "desk") {
        desks[seat.deskId] = null;
        const loungeSlot = lounge.findIndex((occupant) => occupant !== null);
        if (loungeSlot !== -1) {
          const promotedKey = lounge[loungeSlot];
          lounge[loungeSlot] = null;
          if (promotedKey !== null && promotedKey !== undefined) {
            desks[seat.deskId] = promotedKey;
            seats.set(promotedKey, { kind: "desk", deskId: seat.deskId });
            promotedSinceLast.push(promotedKey);
          }
        }
      } else if (seat.kind === "lounge") {
        lounge[seat.slot] = null;
      }
    },

    promoted() {
      const result = promotedSinceLast;
      promotedSinceLast = [];
      return result;
    },
  };
}

export interface ZoneSlots {
  claim(zone: ZoneName, key: string): Point;
  release(key: string): void;
}

type ZoneAssignment =
  | { readonly kind: "slot"; readonly zone: ZoneName; readonly index: number }
  | { readonly kind: "overflow"; readonly zone: ZoneName };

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

  function slotPoint(zone: ZoneName, index: number): Point {
    const point = ZONE_SLOTS[zone][index];
    if (point === undefined)
      throw new Error(`구역 칸이 없음: ${zone}/${index}`);
    return point;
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
