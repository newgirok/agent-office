/**
 * 캐릭터 감독 — 설계 §5.2·§5.4·§5.5·§5.6·§3.7.
 *
 * 스토어의 `AgentView[]`를 `setAgents`로 받아 key별 캐릭터(상태 기계:
 * `character-machine.ts`)를 만들고·바꾸고·내보내며, `tick(now)`마다 그릴
 * `CharacterFrame[]`을 낸다. 시간은 인자로만 받는다(같은 입력 → 같은 출력).
 * 그리는 루프가 멈추지 않게 `setAgents`·`tick`은 어떤 입력에도 던지지 않는다.
 *
 * 쉬기(설계 §3.7)만 예외로 `wallClock()`(기본 `Date.now`)을 본다 — 그리기
 * 시각(`now`·`tick(now)`)과 섞지 않는다. 쉼 동기화(`rest.sync`)는 팀 자리를
 * 다 정한 뒤 `admit`/`receive`/`rejoin`보다 먼저 한 번, 매 `tick`마다 한 번
 * 돈다.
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
import { lookSeed } from "./character-look.ts";
import type { CharacterFrame } from "./director-frame.ts";
import { iconLift, isDelegating, poseOf } from "./director-frame.ts";
import { createLeavingZoneTracker } from "./leaving-zone.ts";
import { labelLeads } from "./lead-label.ts";
import { REST_SLOTS } from "./office-layout.ts";
import { poseFor } from "./pose-for.ts";
import { createRestSlots, wantsRest } from "./rest.ts";
import { roleLabelFallback, roleOf } from "./role.ts";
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

/** 쉬려 하는 보이는(숨지 않은, 나가는 중 아닌) key를 처음 본 순서로. */
function restWanting(
  cast: ReadonlyMap<string, Character>,
  stage: Stage,
  wallNow: number,
  freshView: (c: Character) => AgentView,
): string[] {
  const wanting: string[] = [];
  for (const c of cast.values()) {
    if (c.phase === "leaving") continue;
    if (stage.seatOf(c.key).kind === "hidden") continue;
    const view = c.pending ?? freshView(c);
    if (wantsRest(view, wallNow)) wanting.push(c.key);
  }
  return wanting;
}

export function createDirector(options: {
  now: number;
  reducedMotion: boolean;
  wallClock?: () => number;
}): Director {
  const wallClock = options.wallClock ?? Date.now;
  let teamState: TeamState = EMPTY_TEAM_STATE;
  const stage: Stage = {
    seatOf: (key) => seatOf(teamState, key),
    zones: createZoneSlots(),
    rest: createRestSlots(REST_SLOTS.length),
    reducedMotion: options.reducedMotion,
  };
  const cast = new Map<string, Character>();
  let started = false;
  let lastNow = Number.isFinite(options.now) ? options.now : 0;
  // 걸어 나가는 중인 리드의 구역(`leaving-zone.ts`) — assignTeams가 그 key를
  // teamOf에서 지우기 전에 적어 둔다(설계 §5 "책상 없는 리드도 같은 구역").
  const leavingZone = createLeavingZoneTracker();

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
      lookSeed(view.key),
      !first && shouldGuide(view),
    );
    if (first) placeAtDestination(c, stage);
    cast.set(view.key, c);
  }

  /** 자리가 없던(hidden) 캐릭터는 바로 지운다 — 걷다 사라지는 모습이 없다. */
  function dismiss(c: Character, wasHidden: boolean): void {
    if (wasHidden) {
      stage.zones.release(c.key);
      stage.rest.release(c.key);
      cast.delete(c.key);
    } else {
      // teamState는 아직 이번 호출의 assignTeams를 거치지 않은 값이라(그
      // 다음에 재배정) 여기서 구역을 적어 두면 사라지기 전 구역을 쓸 수 있다.
      leavingZone.capture(teamState, c.key);
      startLeaving(c, stage);
    }
  }

  function frameFor(c: Character, now: number): CharacterFrame {
    const leaving = c.phase === "leaving";
    const seat: Seat = leaving ? { kind: "hidden" } : stage.seatOf(c.key);
    const spec = poseFor(c.target);
    const pose = poseOf(c, seat, stage);
    const role = roleOf(c.target);
    return {
      key: c.key,
      x: Math.round(c.at.x),
      y: Math.round(c.at.y),
      pose,
      icon: spec.icon,
      iconLift: iconLift(spec.icon, now, stage.reducedMotion),
      look: c.look,
      deskId: seat.kind === "desk" ? seat.deskId : null,
      zone: zoneOf(c.key),
      // 자기 책상이 있으면 앉아 있든 아니든 지금 향하는 모습의 화면(§5.1·§5.3).
      monitor: seat.kind === "desk" ? spec.monitor : null,
      bubble: c.target.bubble,
      status: c.target.status,
      label: role.text,
      folder: c.target.folder,
      visible: leaving || seat.kind !== "hidden",
      roleIcon: role.icon,
      lead: c.target.agentId === null,
      leaving,
      labelFallback: roleLabelFallback(c.target),
      updatedAt: c.target.updatedAt,
    };
  }

  /** 캐릭터의 팀 구역(설계 §3.2 `labelLeads`) — 책상이 없어도(걸어 나가는 중 등) 팀이
   * 같으면 같은 구역(`leaving-zone.ts`가 사라지기 전 구역을 기억해 둔다). */
  function zoneOf(key: string): number | null {
    return leavingZone.zoneOf(teamState, key);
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

      // 책상에 있던 캐릭터가 팀 통째로 밀려나 hidden이 되면 문으로 되돌린다
      // (쉼 칸을 잡고 있었다면 그 칸도 함께 풀린다 — Review Focus 5).
      for (const c of cast.values()) {
        if (c.phase === "leaving") continue;
        const was = seatOf(prevTeamState, c.key);
        const next = seatOf(teamState, c.key);
        if (was.kind === "desk" && next.kind === "hidden") {
          hideAtDoor(c, stage);
        }
      }

      // 쉼 동기화 — receive보다 먼저(그래야 쉬다 기다림이 600ms를 안 기다리고
      // 바로 걷는다). "새 행"을 봐야 이 호출에서 막 바뀐 상태를 바로 반영한다.
      stage.rest.sync(
        restWanting(
          cast,
          stage,
          wallClock(),
          (c) => byKey.get(c.key) ?? c.target,
        ),
      );

      for (const view of byKey.values()) {
        const c = cast.get(view.key);
        if (c === undefined) {
          admit(view, first);
        } else if (c.phase === "leaving") {
          rejoin(c, view, stage);
          leavingZone.release(c.key);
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
      stage.rest.sync(restWanting(cast, stage, wallClock(), (c) => c.target));
      const frames: CharacterFrame[] = [];
      for (const c of [...cast.values()]) {
        if (step(c, at, dt, stage)) frames.push(frameFor(c, at));
        else {
          cast.delete(c.key);
          leavingZone.release(c.key);
        }
      }
      return labelLeads(
        frames,
        (key) => cast.get(key)?.target.branch ?? null,
        zoneOf,
      );
    },
  };
}
