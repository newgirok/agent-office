/**
 * 캐릭터 하나의 상태 기계 — 설계 §5.2·§5.4.
 *
 * 단계: `entering`(문에서 들어오는 중) → `walking`(목적지로 가는 중) →
 * `showing`(도착해 모습을 보이는 중) → … → `leaving`(문으로 나가는 중, 도착하면 끝).
 *
 * - 캐릭터는 언제나 `target`(지금 보여 줄 모습)의 자리로 간다. 자리는 매 틱
 *   `seatOf`·구역 칸으로 다시 읽는다.
 * - `showing`은 도착 뒤 `MIN_POSE_MS` 동안 유지하고, 그 사이 온 상태는 마지막
 *   하나만 `pending`에 둔다. 걷는 중 온 상태는 바로 `target`이 된다.
 * - `waiting`은 언제든 바로 `target`이 되고 안내 들르기도 취소한다.
 * - `guide`면 `target`의 자리 대신 회의실 칸에 들러 `MIN_POSE_MS` 서 있는다.
 * - 자리가 hidden이 되면 `hideAtDoor`가 문 앞(`entering`)으로 되돌리고,
 *   `step`은 그동안 단계를 바꾸지 않는다(설계 §3.6).
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { CharacterLook } from "./character-look.ts";
import type { Point, ZoneName } from "./office-layout.ts";
import { DESKS, DOOR, TILE } from "./office-layout.ts";
import { moveAlong, routeTo, samePoint } from "./movement.ts";
import { poseFor } from "./pose-for.ts";
import type { Seat } from "./team-seating.ts";
import type { ZoneSlots } from "./zone-slots.ts";

export const MIN_POSE_MS = 600;
export const WALK_TILES_PER_SEC = 4.5;
export const MAX_TICK_MS = 250;

const PX_PER_MS = (WALK_TILES_PER_SEC * TILE) / 1000;

export type Phase = "entering" | "walking" | "showing" | "leaving";

export interface Character {
  readonly key: string;
  readonly look: CharacterLook;
  /** 지금 보여 주는(걷는 중이면 향하는) 모습. */
  target: AgentView;
  /** `showing` 중 온 상태 중 마지막 하나. */
  pending: AgentView | null;
  phase: Phase;
  at: Point;
  path: Point[];
  /** `showing`을 시작한 시각. `null`이면 다음 tick 시각으로 찍는다. */
  since: number | null;
  /** 회의실 안내 칸에 들르는 중. */
  guide: boolean;
  /** 문에서 막 나타났다 — 첫 tick은 문 위치 그대로 보인다. */
  justEntered: boolean;
  /** 지금 잡고 있는 구역 칸. */
  zone: { readonly name: ZoneName; readonly point: Point } | null;
}

export interface Stage {
  readonly seatOf: (key: string) => Seat;
  readonly zones: ZoneSlots;
  readonly reducedMotion: boolean;
}

export function createCharacter(
  target: AgentView,
  look: CharacterLook,
  guide: boolean,
): Character {
  return {
    key: target.key,
    look,
    target,
    pending: null,
    phase: "entering",
    at: DOOR,
    path: [],
    since: null,
    guide,
    justEntered: true,
    zone: null,
  };
}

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
function destination(c: Character, stage: Stage): Point | null {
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
  return DESKS[seat.deskId]?.seat ?? null;
}

/** 첫 snapshot의 캐릭터 — hidden이면 들어온 모습(entering, 문) 그대로. */
export function placeAtDestination(c: Character, stage: Stage): void {
  if (stage.seatOf(c.key).kind === "hidden") return;
  c.at = destination(c, stage) ?? DOOR;
  c.path = [];
  c.phase = "showing";
  c.since = null;
  c.justEntered = false;
}

/** 팀이 통째로 밀려나 자리가 hidden이 됐다 — 위치를 문으로 되돌린다(설계 §3.6). */
export function hideAtDoor(c: Character, stage: Stage): void {
  dropZone(c, stage);
  c.at = DOOR;
  c.path = [];
  c.phase = "entering";
  c.justEntered = true;
  c.guide = false;
  if (c.pending !== null) {
    c.target = c.pending;
    c.pending = null;
  }
  c.since = null;
}

function walkAgain(c: Character): void {
  c.phase = "walking";
  c.path = [];
}

function sameLook(a: AgentView, b: AgentView): boolean {
  const x = poseFor(a);
  const y = poseFor(b);
  const xZone = x.place.kind === "zone" ? x.place.zone : null;
  const yZone = y.place.kind === "zone" ? y.place.zone : null;
  return (
    x.pose === y.pose &&
    x.icon === y.icon &&
    x.monitor === y.monitor &&
    xZone === yZone
  );
}

/** 있는(나가는 중이 아닌) 캐릭터에 새 상태가 왔다. */
export function receive(c: Character, next: AgentView, stage: Stage): void {
  if (c.phase === "showing" && !c.guide) {
    // 같은 모습이면 말풍선 등만 바로 바꾸고 표시 시간은 이어 간다.
    if (sameLook(next, c.target)) {
      c.target = next;
      c.pending = null;
      return;
    }
    if (next.status !== "waiting") {
      c.pending = next;
      return;
    }
  }
  c.target = next;
  c.pending = null;
  if (next.status === "waiting") {
    c.guide = false;
    if (c.phase !== "showing") return;
    // 이미 책상에 있으면 걷기로 바꾸지 않고 손 들기 표시를 새로 시작한다 —
    // 그래야 이어 온 상태가 "걷는 중 온 상태"로 손 들기를 덮어쓰지 않는다.
    const goal = destination(c, stage);
    if (goal !== null && samePoint(goal, c.at)) c.since = null;
    else walkAgain(c);
  }
}

/** 나가던 캐릭터의 key가 다시 왔다 — 퇴장 취소. */
export function rejoin(c: Character, next: AgentView): void {
  c.target = next;
  c.pending = null;
  c.guide = false;
  walkAgain(c);
}

export function startLeaving(c: Character, stage: Stage): void {
  dropZone(c, stage);
  c.phase = "leaving";
  c.path = [];
  c.pending = null;
  c.guide = false;
}

/** `showing` 중 — 표시 시간이 차면 안내를 끝내거나 대기 모습으로 바꾼다. */
function settle(c: Character, now: number, stage: Stage): void {
  c.since ??= now;
  if (now - c.since < MIN_POSE_MS) return;
  let changed = false;
  if (c.guide) {
    c.guide = false;
    changed = true;
  } else if (c.pending !== null) {
    c.target = c.pending;
    c.pending = null;
    changed = true;
  }
  const goal = destination(c, stage);
  if (changed || (goal !== null && !samePoint(goal, c.at))) walkAgain(c);
}

/** 걷는 단계 — 경로를 맞추고 `dt`만큼 걷는다. 문에 닿은 퇴장이면 false. */
function walk(c: Character, now: number, dt: number, stage: Stage): boolean {
  const goal = destination(c, stage) ?? c.at;
  const end = c.path.at(-1);
  if (end === undefined || !samePoint(end, goal)) c.path = routeTo(c.at, goal);

  if (stage.reducedMotion) {
    c.at = goal;
    c.path = [];
  } else if (!c.justEntered) {
    const moved = moveAlong({ at: c.at, path: c.path }, dt * PX_PER_MS);
    c.at = moved.at;
    c.path = [...moved.path];
  }
  c.justEntered = false;

  if (c.path.length > 0) return true;
  if (c.phase === "leaving") return false;
  c.phase = "showing";
  c.since = now;
  return true;
}

/** 한 틱 진행. 퇴장을 마쳐 프레임에서 빠져야 하면 false. */
export function step(
  c: Character,
  now: number,
  dt: number,
  stage: Stage,
): boolean {
  if (c.phase === "showing") settle(c, now, stage);
  if (c.phase === "showing") return true;
  // 자리가 없는(hidden) 동안은 문 앞에 멈춘다 — 다시 보이면 다음 tick에
  // 바로 문에서 걷는다(설계 §3.6).
  if (c.phase === "entering" && stage.seatOf(c.key).kind === "hidden") {
    return true;
  }
  return walk(c, now, dt, stage);
}
