/**
 * 캐릭터 상태 기계의 자료 구조 — `character-machine.ts`에서 나눔(250줄 제한).
 * `Character`·`Stage` 타입과 만들기만 여기 둔다. 단계 변화는
 * `character-machine.ts`, 목적지 계산은 `character-destination.ts`에 있다.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { CharacterLook } from "./character-look.ts";
import type { Point, ZoneName } from "./office-layout.ts";
import { DOOR, TILE } from "./office-layout.ts";
import type { RestSlots } from "./rest.ts";
import type { Seat } from "./team-seating.ts";
import type { ZoneSlots } from "./zone-slots.ts";

export const MIN_POSE_MS = 600;
export const WALK_TILES_PER_SEC = 4.5;
export const MAX_TICK_MS = 250;

export const PX_PER_MS = (WALK_TILES_PER_SEC * TILE) / 1000;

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
  readonly rest: RestSlots;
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
