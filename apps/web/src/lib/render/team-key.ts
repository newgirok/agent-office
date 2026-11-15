/**
 * 팀 key — 설계 §3.1. key마다 처음 볼 때 팀을 정하고, 그 key가 사라질 때까지
 * 바꾸지 않는다. 메인(agentId === null)은 자기 folder가 팀이다. 서브는 같은
 * sessionId 메인의 팀을 따르고, 메인이 (아직) 없으면 자기 folder로 임시 팀에
 * 앉는다(provisional). 그 세션 메인의 팀이 처음 정해지는 호출에서, 그 세션의
 * 임시 서브를 메인 팀으로 한 번만 옮기고 provisional에서 뺀다 — 그 뒤로는
 * 다시 바꾸지 않는다. 없는 key는 지운다. 순수 함수 — 시간·난수를 쓰지 않는다.
 */

import type { AgentView } from "@agent-office/shared/screen";

export interface TeamKeys {
  readonly teamOf: ReadonlyMap<string, string>;
  readonly provisional: ReadonlySet<string>;
}

export const EMPTY_TEAM_KEYS: TeamKeys = {
  teamOf: new Map(),
  provisional: new Set(),
};

/** 지금 목록에서 그 sessionId의 메인을 찾아 이미 정해진 팀을 돌려준다. */
function mainTeamFor(
  sessionId: string,
  agents: readonly AgentView[],
  teamOf: ReadonlyMap<string, string>,
): string | undefined {
  const main = agents.find(
    (agent) => agent.agentId === null && agent.sessionId === sessionId,
  );
  return main === undefined ? undefined : teamOf.get(main.key);
}

export function resolveTeams(
  agents: readonly AgentView[],
  prev: TeamKeys,
): TeamKeys {
  const present = new Set(agents.map((agent) => agent.key));
  const teamOf = new Map(prev.teamOf);
  const provisional = new Set(prev.provisional);

  for (const key of teamOf.keys()) {
    if (!present.has(key)) {
      teamOf.delete(key);
      provisional.delete(key);
    }
  }

  // 메인부터 정한다 — 같은 호출에서 메인 팀이 막 정해진 세션을 알아야 한다.
  const newlyDecidedMain = new Map<string, string>();
  for (const agent of agents) {
    if (agent.agentId === null && !teamOf.has(agent.key)) {
      teamOf.set(agent.key, agent.folder);
      newlyDecidedMain.set(agent.sessionId, agent.folder);
    }
  }

  for (const agent of agents) {
    if (agent.agentId === null) continue;

    if (!teamOf.has(agent.key)) {
      const mainTeam = mainTeamFor(agent.sessionId, agents, teamOf);
      if (mainTeam !== undefined) {
        teamOf.set(agent.key, mainTeam);
      } else {
        teamOf.set(agent.key, agent.folder);
        provisional.add(agent.key);
      }
      continue;
    }

    if (provisional.has(agent.key)) {
      const justDecided = newlyDecidedMain.get(agent.sessionId);
      if (justDecided !== undefined) {
        teamOf.set(agent.key, justDecided);
        provisional.delete(agent.key);
      }
    }
  }

  return { teamOf, provisional };
}
