/**
 * 걸어 나가는 중인 리드의 팀 구역 — `director.ts`에서 나눔(250줄 제한).
 *
 * `team-seating.ts`의 `assignTeams`는 그 호출의 `agents` 목록에 없는 key를
 * `teamOf`에서 바로 지운다(자리 배정에도 쓰는 값이라 `team-key.ts`는 손대지
 * 않는다 — present 집합을 넓히면 떠난 key가 팀 자리를 다시 잡는 부작용이
 * 생긴다). 그래서 리드가 "걸어 나가는 중"(phase `leaving`)이 되는 바로 그
 * `setAgents` 호출 안에서 팀 배정을 다시 하면, 그 key의 구역 정보가 곧장
 * 사라진다. `labelLeads`(설계 §5 "책상 없는 리드도 같은 구역")가 쓸 구역을
 * 지키려면, 사라지기 전(= `assignTeams`가 돌기 전) 구역을 적어 뒀다가, 퇴장이
 * 끝나 캐릭터가 지워지거나 다시 합류할 때만 지워야 한다.
 */

import type { TeamState } from "./team-seating.ts";

/** 팀 구역(설계 §3.2) — 지정한 팀 상태 기준, key의 팀을 모르면 `null`. */
export function zoneOfState(state: TeamState, key: string): number | null {
  const team = state.teamKeys.teamOf.get(key);
  if (team === undefined) return null;
  return state.zoneOfTeam.get(team) ?? null;
}

export interface LeavingZoneTracker {
  /** 걸어 나가기 시작할 때(그 key가 아직 지워지지 않은 `state` 기준) 구역을
   * 적어 둔다. 팀을 모르면(구역 없음) 아무것도 적지 않는다. */
  capture(state: TeamState, key: string): void;
  /** 다시 합류하거나(rejoin) 퇴장이 끝나(cast에서 빠짐) 적어 둔 값이 더는
   * 필요 없을 때 지운다. */
  release(key: string): void;
  /** 적어 둔 구역이 있으면 그 값, 없으면 지금 팀 상태 기준 구역. */
  zoneOf(state: TeamState, key: string): number | null;
}

export function createLeavingZoneTracker(): LeavingZoneTracker {
  const kept = new Map<string, number>();
  return {
    capture(state, key) {
      const zone = zoneOfState(state, key);
      if (zone !== null) kept.set(key, zone);
    },
    release(key) {
      kept.delete(key);
    },
    zoneOf(state, key) {
      return kept.get(key) ?? zoneOfState(state, key);
    },
  };
}
