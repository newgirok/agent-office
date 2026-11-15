/**
 * 팀(구역) 배정 — 설계 §3.1·§3.6. resolveTeams로 팀을 정하고, 빈 구역(낮은
 * 번호부터)을 안 앉은 팀 중 (급함 큰 순, 처음 본 순)으로 채운다. 바꾸기:
 * 숨은 급함 2(waiting) 팀을 기다림을 먼저 시작한 순으로, 보이는 급함 0 팀
 * 중 `마지막`이 가장 작은(같으면 늦게 온) 팀과 바꾼다(없으면 멈춤). 끝으로
 * 보이는 팀마다 seatZone. 밀려난 팀은 모든 key가 hidden. 순수 함수.
 */

import type { AgentView } from "@agent-office/shared/screen";
import { SEATS_PER_ZONE, ZONE_COUNT } from "./office-layout.ts";
import { EMPTY_TEAM_KEYS, resolveTeams } from "./team-key.ts";
import type { TeamKeys } from "./team-key.ts";
import type { ZoneMember } from "./zone-seating.ts";
import { seatZone } from "./zone-seating.ts";

export type Seat =
  | { readonly kind: "desk"; readonly deskId: number }
  | { readonly kind: "hidden" };

export interface ZoneSign {
  readonly name: string;
  readonly hidden: number;
  readonly hiddenWaiting: boolean;
}

export interface OfficeBoard {
  readonly zones: readonly (ZoneSign | null)[];
  readonly hiddenTeams: number;
  readonly hiddenTeamsWaiting: boolean;
}

export interface TeamState {
  readonly teamKeys: TeamKeys;
  readonly keyOrder: ReadonlyMap<string, number>;
  readonly nextKeyOrder: number;
  readonly keyWaitingOrder: ReadonlyMap<string, number>;
  readonly nextWaitingOrder: number;
  readonly teamOrder: ReadonlyMap<string, number>;
  readonly nextTeamOrder: number;
  readonly zoneOfTeam: ReadonlyMap<string, number>;
  readonly zoneSeats: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly teamMembers: ReadonlyMap<string, readonly ZoneMember[]>;
}

const HIDDEN: Seat = { kind: "hidden" };

export const EMPTY_TEAM_STATE: TeamState = {
  teamKeys: EMPTY_TEAM_KEYS,
  keyOrder: new Map(),
  nextKeyOrder: 0,
  keyWaitingOrder: new Map(),
  nextWaitingOrder: 0,
  teamOrder: new Map(),
  nextTeamOrder: 0,
  zoneOfTeam: new Map(),
  zoneSeats: new Map(),
  teamMembers: new Map(),
};

/** 지워진 key를 뺀, 아직 못 정해진 key에 다음 번호를 매긴다(처음 본 순서). */
function advanceCounter(
  prevMap: ReadonlyMap<string, number>,
  present: ReadonlySet<string>,
  nextStart: number,
): { map: Map<string, number>; next: number } {
  const map = new Map(prevMap);
  for (const key of map.keys()) if (!present.has(key)) map.delete(key);
  let next = nextStart;
  for (const key of present) {
    if (!map.has(key)) {
      map.set(key, next);
      next += 1;
    }
  }
  return { map, next };
}

function urgencyOf(members: readonly AgentView[]): number {
  if (members.some((m) => m.status === "waiting")) return 2;
  if (members.some((m) => m.status === "failed")) return 1;
  return 0;
}

function lastOf(members: readonly AgentView[]): number {
  return members.reduce((max, m) => Math.max(max, m.updatedAt), -Infinity);
}

export function assignTeams(
  agents: readonly AgentView[],
  prev: TeamState,
): TeamState {
  const teamKeys = resolveTeams(agents, prev.teamKeys);
  const keyOrderStep = advanceCounter(
    prev.keyOrder,
    new Set(agents.map((a) => a.key)),
    prev.nextKeyOrder,
  );
  const keyWaitingOrderStep = advanceCounter(
    prev.keyWaitingOrder,
    new Set(agents.filter((a) => a.status === "waiting").map((a) => a.key)),
    prev.nextWaitingOrder,
  );
  const keyOrder = keyOrderStep.map;
  const keyWaitingOrder = keyWaitingOrderStep.map;
  const membersByTeam = new Map<string, AgentView[]>();
  for (const agent of agents) {
    const team = teamKeys.teamOf.get(agent.key);
    if (team === undefined) continue;
    const list = membersByTeam.get(team);
    if (list !== undefined) list.push(agent);
    else membersByTeam.set(team, [agent]);
  }
  const teamsPresent = new Set(membersByTeam.keys());

  const teamOrderStep = advanceCounter(
    prev.teamOrder,
    teamsPresent,
    prev.nextTeamOrder,
  );
  const teamOrder = teamOrderStep.map;
  const zoneOfTeam = new Map<string, number>();
  for (const [team, zone] of prev.zoneOfTeam) {
    if (teamsPresent.has(team)) zoneOfTeam.set(team, zone);
  }
  const urgencyOfTeam = (t: string): number =>
    urgencyOf(membersByTeam.get(t) ?? []);
  const lastOfTeam = (t: string): number => lastOf(membersByTeam.get(t) ?? []);

  function hiddenTeamsByPriority(): string[] {
    return [...teamsPresent]
      .filter((t) => !zoneOfTeam.has(t))
      .sort((a, b) => {
        const diff = urgencyOfTeam(b) - urgencyOfTeam(a);
        return diff !== 0
          ? diff
          : (teamOrder.get(a) ?? 0) - (teamOrder.get(b) ?? 0);
      });
  }

  for (let zone = 0; zone < ZONE_COUNT; zone += 1) {
    if (new Set(zoneOfTeam.values()).has(zone)) continue;
    const best = hiddenTeamsByPriority()[0];
    if (best === undefined) break;
    zoneOfTeam.set(best, zone);
  }
  const teamWaitStart = (team: string): number => {
    const starts = (membersByTeam.get(team) ?? [])
      .filter((m) => m.status === "waiting")
      .map((m) => keyWaitingOrder.get(m.key) ?? Infinity);
    return starts.length === 0 ? Infinity : Math.min(...starts);
  };

  // 바꾸기 검사 — 숨은 급함 2 팀을 기다림을 먼저 시작한 순으로.
  for (;;) {
    const hiddenUrgent = [...teamsPresent]
      .filter((t) => !zoneOfTeam.has(t) && urgencyOfTeam(t) === 2)
      .sort((a, b) => teamWaitStart(a) - teamWaitStart(b));
    const h = hiddenUrgent[0];
    if (h === undefined) break;

    const visibleQuiet = [...zoneOfTeam.keys()]
      .filter((t) => urgencyOfTeam(t) === 0)
      .sort((a, b) => {
        const diff = lastOfTeam(a) - lastOfTeam(b);
        return diff !== 0
          ? diff
          : (teamOrder.get(b) ?? 0) - (teamOrder.get(a) ?? 0);
      });
    const v = visibleQuiet[0];
    if (v === undefined) break;

    const zone = zoneOfTeam.get(v) as number;
    zoneOfTeam.delete(v);
    zoneOfTeam.set(h, zone);
  }

  const teamMembers = new Map<string, readonly ZoneMember[]>();
  for (const [team, members] of membersByTeam) {
    teamMembers.set(
      team,
      members.map((m) => ({
        key: m.key,
        lead: m.agentId === null,
        status: m.status,
        updatedAt: m.updatedAt,
        order: keyOrder.get(m.key) ?? 0,
        waitingOrder: keyWaitingOrder.get(m.key) ?? Infinity,
      })),
    );
  }

  const zoneSeats = new Map<string, ReadonlyMap<string, number>>();
  for (const team of zoneOfTeam.keys()) {
    const prevSeat = prev.zoneOfTeam.has(team)
      ? prev.zoneSeats.get(team)
      : undefined;
    zoneSeats.set(
      team,
      seatZone(teamMembers.get(team) ?? [], prevSeat ?? new Map()),
    );
  }

  return {
    teamKeys,
    keyOrder,
    nextKeyOrder: keyOrderStep.next,
    keyWaitingOrder,
    nextWaitingOrder: keyWaitingOrderStep.next,
    teamOrder,
    nextTeamOrder: teamOrderStep.next,
    zoneOfTeam,
    zoneSeats,
    teamMembers,
  };
}

export function seatOf(state: TeamState, key: string): Seat {
  const team = state.teamKeys.teamOf.get(key);
  if (team === undefined) return HIDDEN;
  const zone = state.zoneOfTeam.get(team);
  if (zone === undefined) return HIDDEN;
  const seat = state.zoneSeats.get(team)?.get(key);
  if (seat === undefined) return HIDDEN;
  return { kind: "desk", deskId: zone * SEATS_PER_ZONE + seat };
}

export function boardOf(state: TeamState): OfficeBoard {
  const zones = new Array<ZoneSign | null>(ZONE_COUNT).fill(null);
  for (const [team, zone] of state.zoneOfTeam) {
    const members = state.teamMembers.get(team) ?? [];
    const seatMap = state.zoneSeats.get(team);
    const hiddenMembers = members.filter((m) => !seatMap?.has(m.key));
    zones[zone] = {
      name: team,
      hidden: hiddenMembers.length,
      hiddenWaiting: hiddenMembers.some((m) => m.status === "waiting"),
    };
  }

  let hiddenTeams = 0;
  let hiddenTeamsWaiting = false;
  for (const [team, members] of state.teamMembers) {
    if (state.zoneOfTeam.has(team)) continue;
    hiddenTeams += 1;
    if (members.some((m) => m.status === "waiting")) hiddenTeamsWaiting = true;
  }

  return { zones, hiddenTeams, hiddenTeamsWaiting };
}
