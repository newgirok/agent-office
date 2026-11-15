/**
 * 캐릭터의 "지금 가야 할 곳" — `character-machine.ts`에서 나눔(250줄 제한).
 * 목적지 순서(설계 §3.6·§3.7): 나가는 중 → `DOOR`, hidden → 멈춤, 안내 →
 * 회의실 칸, 구역 활동 → 구역 칸, 쉼 칸이 있으면 → 쉼 칸, 그 밖 → 자기 책상.
 */

import type { Character, Stage } from "./character-core.ts";
import type { Point, ZoneName } from "./office-layout.ts";
import { DESKS, DOOR, REST_SLOTS } from "./office-layout.ts";
import { poseFor } from "./pose-for.ts";

function zonePoint(c: Character, stage: Stage, name: ZoneName): Point {
  if (c.zone?.name === name) return c.zone.point;
  stage.zones.release(c.key);
  const point = stage.zones.claim(name, c.key);
  c.zone = { name, point };
  return point;
}

export function dropZone(c: Character, stage: Stage): void {
  if (c.zone === null) return;
  stage.zones.release(c.key);
  c.zone = null;
}

/** 지금 가야 할 곳. 안 보이는(hidden) 자리면 `null` — 움직이지 않는다. */
export function destination(c: Character, stage: Stage): Point | null {
  if (c.phase === "leaving") return DOOR;
  const seat = stage.seatOf(c.key);
  if (seat.kind === "hidden") {
    dropZone(c, stage);
    return null;
  }
  const place = poseFor(c.target).place;
  if (c.guide) return zonePoint(c, stage, "meeting");
  if (place.kind === "zone") return zonePoint(c, stage, place.zone);
  dropZone(c, stage);
  const restSlot = stage.rest.slotOf(c.key);
  if (restSlot !== null) {
    const point = REST_SLOTS[restSlot]?.point;
    if (point !== undefined) return point;
  }
  return DESKS[seat.deskId]?.seat ?? null;
}
