/**
 * 탭 제목 — 설계 §5.3. 기다리는 에이전트가 있으면 앞에 `(기다림 N) `을 붙여
 * 브라우저 탭(3단계에서는 창 제목)에서도 놓치지 않게 한다.
 */

import type { AgentView } from "@agent-office/shared/screen";

export function waitingTitle(
  base: string,
  agents: readonly AgentView[],
): string {
  const waiting = agents.filter((agent) => agent.status === "waiting").length;
  return waiting > 0 ? `(기다림 ${waiting}) ${base}` : base;
}
