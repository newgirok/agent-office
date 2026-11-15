/**
 * 캐릭터 한 명의 프레임 계산 — `director.ts`에서 나눔(250줄 제한). `frameFor`가
 * 쓰는 순수 조각: 자세·프레임 번호·아이콘 튐과 `CharacterFrame` 모양.
 * 쉬기 자세(설계 §3.7): `showing`이고 자기 쉼 칸 위면 소파 칸 `"sofa-rest"`,
 * 카운터 칸 `"stand"`. 쉼 칸을 못 받았으면(다 찼으면) 평소 규칙 그대로.
 */

import type { AgentView, Status } from "@agent-office/shared/screen";
import type { Character, Stage } from "./character-core.ts";
import type { CharacterLook } from "./character-look.ts";
import { samePoint, walkPose } from "./movement.ts";
import { DESKS, REST_SLOTS } from "./office-layout.ts";
import { poseFor } from "./pose-for.ts";
import type { Icon, Pose } from "./sprites/character-sprites.ts";
import { POSE_FRAMES } from "./sprites/character-sprites.ts";
import type { RoleIcon } from "./sprites/character/role-icons.ts";
import type { MonitorScreen } from "./sprites/office-sprites.ts";
import type { Seat } from "./team-seating.ts";

/** 12fps — 83ms마다 다음 프레임. */
const FRAME_MS = 83;
/** 기다림 아이콘만 약 1Hz로 튄다 — 500ms(12fps에서 6프레임) 위, 500ms 제자리. */
const ALERT_LIFT_PX = 2;
const ALERT_HALF_MS = 500;

export interface CharacterFrame {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly pose: Pose;
  readonly frame: number;
  readonly icon: Icon | null;
  /** 아이콘을 제자리보다 몇 논리 px 위에 그릴지 — 기다림만 0↔2, 나머지·reducedMotion은 늘 0. */
  readonly iconLift: number;
  readonly look: CharacterLook;
  readonly deskId: number | null;
  /** 자기 책상이 있으면(앉아 있든 아니든) `target`의 모니터 화면, 없으면 null. 빈 책상은 렌더러가 `off`로. */
  readonly monitor: MonitorScreen | null;
  readonly bubble: string;
  readonly status: Status;
  readonly label: string;
  readonly visible: boolean;
  /** 역할 아이콘(설계 §3.2) — `roleOf(...).icon`. */
  readonly roleIcon: RoleIcon;
  /** 메인 세션(`agentId === null`)인가. */
  readonly lead: boolean;
  readonly updatedAt: number;
}

export function isDelegating(view: AgentView): boolean {
  return view.status === "working" && view.activity === "delegate";
}

/** 배정만 책상이 아니라 실제로 자기 좌석에 와 있는가. */
function atOwnDesk(c: Character, seat: Seat): boolean {
  if (seat.kind !== "desk") return false;
  const point = DESKS[seat.deskId]?.seat;
  return point !== undefined && samePoint(c.at, point);
}

/** 자기 쉼 칸 위(실제로 그 자리에 와 있을 때)면 그 칸 종류의 쉬기 자세,
 * 아니면 `null`(쉼 칸이 없거나, 칸은 받았지만 아직 걸어가는 중이다). */
function restPoseOf(c: Character, stage: Stage): Pose | null {
  const slot = stage.rest.slotOf(c.key);
  if (slot === null) return null;
  const point = REST_SLOTS[slot]?.point;
  if (point === undefined || !samePoint(c.at, point)) return null;
  return REST_SLOTS[slot]?.seat === "counter" ? "stand" : "sofa-rest";
}

export function poseOf(c: Character, seat: Seat, stage: Stage): Pose {
  if (c.phase !== "showing") return walkPose(c.at, c.path[0]);
  const rest = restPoseOf(c, stage);
  if (rest !== null) return rest;
  const spec = poseFor(c.target);
  if (c.guide) return "stand";
  if (spec.place.kind === "zone" || atOwnDesk(c, seat)) return spec.pose;
  return "stand";
}

export function frameNumber(
  pose: Pose,
  now: number,
  reducedMotion: boolean,
): number {
  const count = POSE_FRAMES[pose].length;
  if (reducedMotion || count <= 1) return 0;
  const index = Math.floor(now / FRAME_MS) % count;
  return index < 0 ? index + count : index;
}

/** 기다림이 끝남·막힘보다 먼저 눈에 들어오게 기다림만 튄다(Task 10 위계). */
export function iconLift(
  icon: Icon | null,
  now: number,
  reducedMotion: boolean,
): number {
  if (icon !== "alert" || reducedMotion) return 0;
  return Math.floor(now / ALERT_HALF_MS) % 2 === 0 ? ALERT_LIFT_PX : 0;
}
