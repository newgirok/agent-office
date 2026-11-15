/**
 * 캐릭터 하나의 상태 기계 — 설계 §5.2·§5.4·§3.7.
 *
 * 단계: `entering`(문에서 들어오는 중) → `walking`(목적지로 가는 중) →
 * `showing`(도착해 모습을 보이는 중) → … → `leaving`(문으로 나가는 중, 도착하면 끝).
 *
 * - 캐릭터는 언제나 `target`(지금 보여 줄 모습)의 자리로 간다. 자리는 매 틱
 *   `seatOf`·구역 칸·쉼 칸(`character-destination.ts`)으로 다시 읽는다.
 * - `showing`은 도착 뒤 `MIN_POSE_MS` 동안 유지하고, 그 사이 온 상태는 마지막
 *   하나만 `pending`에 둔다. 걷는 중 온 상태는 바로 `target`이 된다.
 * - `waiting`은 언제든 바로 `target`이 되고 안내 들르기도 취소한다.
 * - `guide`면 `target`의 자리 대신 회의실 칸에 들러 `MIN_POSE_MS` 서 있는다.
 * - 자리가 hidden이 되면 `hideAtDoor`가 문 앞(`entering`)으로 되돌리고,
 *   `step`은 그동안 단계를 바꾸지 않는다(설계 §3.6).
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { Character, Stage } from "./character-core.ts";
import { MIN_POSE_MS, PX_PER_MS } from "./character-core.ts";
import { destination, dropZone } from "./character-destination.ts";
import { moveAlong, routeTo, samePoint } from "./movement.ts";
import { DOOR } from "./office-layout.ts";
import { poseFor } from "./pose-for.ts";

export {
  MAX_TICK_MS,
  MIN_POSE_MS,
  WALK_TILES_PER_SEC,
  createCharacter,
} from "./character-core.ts";
export type { Character, Phase, Stage } from "./character-core.ts";

/** 첫 snapshot의 캐릭터 — hidden이면 들어온 모습(entering, 문) 그대로. */
export function placeAtDestination(c: Character, stage: Stage): void {
  if (stage.seatOf(c.key).kind === "hidden") return;
  c.at = destination(c, stage) ?? DOOR;
  c.path = [];
  c.phase = "showing";
  c.since = null;
  c.justEntered = false;
}

/** 팀이 통째로 밀려나 자리가 hidden이 됐다 — 위치를 문으로 되돌린다(설계 §3.6).
 * 쉼 칸을 잡고 있었다면 함께 놓는다. */
export function hideAtDoor(c: Character, stage: Stage): void {
  dropZone(c, stage);
  stage.rest.release(c.key);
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

/** 나가던 캐릭터의 key가 다시 왔다 — 퇴장 취소. 그 사이 팀이 통째로 숨어
 * 자리가 hidden이면(컨트롤러 결정 결함 수정) 걷는 대신 문 앞에서 멈춘다. */
export function rejoin(c: Character, next: AgentView, stage: Stage): void {
  c.target = next;
  c.pending = null;
  c.guide = false;
  if (stage.seatOf(c.key).kind === "hidden") {
    hideAtDoor(c, stage);
    return;
  }
  walkAgain(c);
}

/** 나가는 캐릭터 — 쉼 칸을 잡고 있었다면 함께 놓는다. */
export function startLeaving(c: Character, stage: Stage): void {
  dropZone(c, stage);
  stage.rest.release(c.key);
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
