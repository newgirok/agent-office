/**
 * 책상·구역 칸 배정 — 설계 §5.5(책상)·§5.2 끝(같은 자리에 여럿).
 *
 * `Seating`: 처음 본 순서로 빈 책상(`DESKS.length`개) → 휴게 공간(`REST_SLOTS.length`칸)
 * → 그 너머는 `hidden`(그리지 않음). 책상 key가 사라지면 휴게 공간에서 가장
 * 먼저 온 key를 그 책상으로 올린다(`promoted()`가 Task 5에 알려 줘서 걷게 한다).
 *
 * `ZoneSlots`: 책상 밖 구역(자료실 등)마다 둔 서는 칸을 먼저 온 순서로 쓰고,
 * 칸이 다 차면 첫 칸 옆(반 타일)에 겹쳐 세운다.
 */

import type { Point, ZoneName } from "./office-layout.ts";
import { DESKS, DOOR, REST_SLOTS, TILE, ZONE_SLOTS } from "./office-layout.ts";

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

const DESK_COUNT = DESKS.length;
const LOUNGE_COUNT = REST_SLOTS.length;
const HIDDEN_SEAT: Seat = { kind: "hidden" };

function firstFreeIndex(slots: readonly (string | null)[]): number {
  return slots.findIndex((occupant) => occupant === null);
}

/** 칸 번호가 아니라 도착 순서가 가장 앞선 key를 고른다(없으면 undefined). */
function earliestArrival(
  keys: readonly string[],
  arrivalOrder: ReadonlyMap<string, number>,
): string | undefined {
  return keys.reduce<string | undefined>((earliest, key) => {
    if (earliest === undefined) return key;
    const earliestOrder = arrivalOrder.get(earliest) ?? Infinity;
    const order = arrivalOrder.get(key) ?? Infinity;
    return order < earliestOrder ? key : earliest;
  }, undefined);
}

export function createSeating(): Seating {
  const desks = new Array<string | null>(DESK_COUNT).fill(null);
  const lounge = new Array<string | null>(LOUNGE_COUNT).fill(null);
  const seats = new Map<string, Seat>();
  const arrivalOrder = new Map<string, number>();
  let nextArrival = 0;
  let promotedSinceLast: string[] = [];

  /** 책상이 비어 생긴 휴게 칸(slot)에 숨김 중 가장 먼저 온 key를 채운다. */
  function backfillLoungeFromHidden(slot: number): void {
    const hiddenKeys = [...seats.entries()]
      .filter(([, seat]) => seat.kind === "hidden")
      .map(([key]) => key);
    const nextKey = earliestArrival(hiddenKeys, arrivalOrder);
    if (nextKey === undefined) return;
    lounge[slot] = nextKey;
    seats.set(nextKey, { kind: "lounge", slot });
  }

  /** 책상(deskId)이 비면 휴게에서 가장 먼저 온 key를 올리고, 빈 휴게 칸은 숨김으로 메운다. */
  function promoteFromLounge(deskId: number): void {
    const loungeKeys = lounge.filter((key): key is string => key !== null);
    const promotedKey = earliestArrival(loungeKeys, arrivalOrder);
    if (promotedKey === undefined) return;

    const slot = lounge.indexOf(promotedKey);
    lounge[slot] = null;
    desks[deskId] = promotedKey;
    seats.set(promotedKey, { kind: "desk", deskId });
    promotedSinceLast.push(promotedKey);

    backfillLoungeFromHidden(slot);
  }

  return {
    seatOf(key) {
      // 모르는 key는 아직 add되지 않았거나 이미 remove된 캐릭터일 수 있다 —
      // 그리는 쪽이 던지지 않도록 안 보이는 hidden으로 본다.
      return seats.get(key) ?? HIDDEN_SEAT;
    },

    add(key) {
      const existing = seats.get(key);
      if (existing !== undefined) return existing;
      arrivalOrder.set(key, nextArrival);
      nextArrival += 1;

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

      seats.set(key, HIDDEN_SEAT);
      return HIDDEN_SEAT;
    },

    remove(key) {
      const seat = seats.get(key);
      // 이미 지워졌거나 한 번도 add되지 않은 key의 remove는 조용히 무시한다.
      if (seat === undefined) return;
      seats.delete(key);
      arrivalOrder.delete(key);

      if (seat.kind === "desk") {
        desks[seat.deskId] = null;
        promoteFromLounge(seat.deskId);
      } else if (seat.kind === "lounge") {
        lounge[seat.slot] = null;
        backfillLoungeFromHidden(seat.slot);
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
