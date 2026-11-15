/**
 * 캐릭터 감독 — 설계 §5.2·§5.4·§5.5·§5.6.
 *
 * 스토어의 `AgentView[]`를 `setAgents`로 받아 key별 캐릭터(상태 기계:
 * `character-machine.ts`)를 만들고·바꾸고·내보내며, `tick(now)`마다 그릴
 * `CharacterFrame[]`을 낸다. 시간은 인자로만 받는다(같은 입력 → 같은 출력).
 * 그리는 루프가 멈추지 않게 `setAgents`·`tick`은 어떤 입력에도 던지지 않는다.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { Character, Stage } from "./character-core.ts";
import {
  MAX_TICK_MS,
  createCharacter,
  hideAtDoor,
  placeAtDestination,
  receive,
  rejoin,
  startLeaving,
  step,
} from "./character-machine.ts";
import { lookFor } from "./character-look.ts";
import type { CharacterFrame } from "./director-frame.ts";
import {
  frameNumber,
  iconLift,
  isDelegating,
  poseOf,
} from "./director-frame.ts";
import { poseFor } from "./pose-for.ts";
import { roleOf } from "./role.ts";
import { createZoneSlots } from "./zone-slots.ts";
import type { OfficeBoard, Seat, TeamState } from "./team-seating.ts";
import {
  EMPTY_TEAM_STATE,
  assignTeams,
  boardOf,
  seatOf,
} from "./team-seating.ts";

export type { CharacterFrame } from "./director-frame.ts";
export {
  MAX_TICK_MS,
  MIN_POSE_MS,
  WALK_TILES_PER_SEC,
} from "./character-machine.ts";

export interface Director {
  setAgents(agents: readonly AgentView[]): void;
  tick(now: number): readonly CharacterFrame[];
  /** 마지막 `setAgents`의 팀 구역 배치판(설계 §3.5) — 처음엔 구역 4개가 빈 판. */
  board(): OfficeBoard;
  readonly reducedMotion: boolean;
}

export function createDirector(options: {
  now: number;
  reducedMotion: boolean;
}): Director {
  let teamState: TeamState = EMPTY_TEAM_STATE;
  const stage: Stage = {
    seatOf: (key) => seatOf(teamState, key),
    zones: createZoneSlots(),
    reducedMotion: options.reducedMotion,
  };
  const cast = new Map<string, Character>();
  let started = false;
  let lastNow = Number.isFinite(options.now) ? options.now : 0;

  /** 같은 세션의 메인이 회의실에서 손짓 중이면 새 서브는 그 옆 칸에 들른다. */
  function shouldGuide(view: AgentView): boolean {
    // 첫 상태가 waiting이면 들르지 않고 곧장 책상으로(기다림을 늦추지 않음).
    if (view.agentId === null || view.status === "waiting") return false;
    return [...cast.values()].some(
      (c) =>
        c.phase !== "leaving" &&
        c.target.agentId === null &&
        c.target.sessionId === view.sessionId &&
        isDelegating(c.target),
    );
  }

  function admit(view: AgentView, first: boolean): void {
    const c = createCharacter(
      view,
      lookFor(view.key),
      !first && shouldGuide(view),
    );
    if (first) placeAtDestination(c, stage);
    cast.set(view.key, c);
  }

  /** 자리가 없던(hidden) 캐릭터는 바로 지운다 — 걷다 사라지는 모습이 없다. */
  function dismiss(c: Character, wasHidden: boolean): void {
    if (wasHidden) {
      stage.zones.release(c.key);
      cast.delete(c.key);
    } else {
      startLeaving(c, stage);
    }
  }

  function frameFor(c: Character, now: number): CharacterFrame {
    const leaving = c.phase === "leaving";
    const seat: Seat = leaving ? { kind: "hidden" } : stage.seatOf(c.key);
    const spec = poseFor(c.target);
    const pose = poseOf(c, seat);
    const role = roleOf(c.target);
    return {
      key: c.key,
      x: Math.round(c.at.x),
      y: Math.round(c.at.y),
      pose,
      frame: frameNumber(pose, now, stage.reducedMotion),
      icon: spec.icon,
      iconLift: iconLift(spec.icon, now, stage.reducedMotion),
      look: c.look,
      deskId: seat.kind === "desk" ? seat.deskId : null,
      // 자기 책상이 있으면 앉아 있든 아니든 지금 향하는 모습의 화면(§5.1·§5.3).
      monitor: seat.kind === "desk" ? spec.monitor : null,
      bubble: c.target.bubble,
      status: c.target.status,
      label: role.text,
      visible: leaving || seat.kind !== "hidden",
      roleIcon: role.icon,
      lead: c.target.agentId === null,
      updatedAt: c.target.updatedAt,
    };
  }

  return {
    reducedMotion: options.reducedMotion,

    setAgents(agents) {
      const first = !started;
      started = true;
      const byKey = new Map<string, AgentView>();
      for (const view of agents) byKey.set(view.key, view);
      const prevTeamState = teamState;

      // 먼저 내보내야 빈 구역에 새 key가 바로 앉는다. 이전 자리가 hidden이면
      // 걷다 사라지는 모습 없이 바로 지운다(설계 §3.6).
      for (const c of [...cast.values()]) {
        if (!byKey.has(c.key) && c.phase !== "leaving") {
          dismiss(c, seatOf(prevTeamState, c.key).kind === "hidden");
        }
      }

      teamState = assignTeams(agents, teamState);

      // 책상에 있던 캐릭터가 팀 통째로 밀려나 hidden이 되면 문으로 되돌린다.
      for (const c of cast.values()) {
        if (c.phase === "leaving") continue;
        const was = seatOf(prevTeamState, c.key);
        const next = seatOf(teamState, c.key);
        if (was.kind === "desk" && next.kind === "hidden") {
          hideAtDoor(c, stage);
        }
      }

      for (const view of byKey.values()) {
        const c = cast.get(view.key);
        if (c === undefined) {
          admit(view, first);
        } else if (c.phase === "leaving") {
          rejoin(c, view);
        } else {
          receive(c, view, stage);
        }
      }
    },

    board() {
      return boardOf(teamState);
    },

    tick(now) {
      const at = Number.isFinite(now) ? now : lastNow;
      const dt = Math.min(MAX_TICK_MS, Math.max(0, at - lastNow));
      lastNow = at;
      const frames: CharacterFrame[] = [];
      for (const c of [...cast.values()]) {
        if (step(c, at, dt, stage)) frames.push(frameFor(c, at));
        else cast.delete(c.key);
      }
      return frames;
    },
  };
}
