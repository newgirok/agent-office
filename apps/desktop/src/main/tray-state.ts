/**
 * 트레이 상태·툴팁 — 3단계 설계 §3.6. 순수 함수만(Electron 없음) — 접착은 `tray.ts`.
 */

import type { AgentView } from "@agent-office/shared";
import type { ServerHostState } from "./server-host.ts";

export const TRAY_STATES = ["none", "working", "waiting", "error"] as const;
export type TrayState = (typeof TRAY_STATES)[number];

/** 우선순위: 서버 running 아님 → error, waiting 하나라도 → waiting, working 하나라도 → working, 아니면 none. */
export function trayStateOf(
  agents: readonly AgentView[],
  server: ServerHostState,
): TrayState {
  if (server.kind !== "running") {
    return "error";
  }
  if (agents.some((agent) => agent.status === "waiting")) {
    return "waiting";
  }
  if (agents.some((agent) => agent.status === "working")) {
    return "working";
  }
  return "none";
}

export function trayTooltip(
  agents: readonly AgentView[],
  server: ServerHostState,
): string {
  if (server.kind === "port-in-use") {
    return `에이전트 사무실 — ${server.port} 포트를 다른 프로그램이 쓰고 있어요`;
  }
  if (server.kind === "failed") {
    return "에이전트 사무실 — 서버를 시작하지 못했어요";
  }

  const waitingCount = agents.filter((a) => a.status === "waiting").length;
  const workingCount = agents.filter((a) => a.status === "working").length;
  const parts: string[] = [];
  if (waitingCount > 0) {
    parts.push(`기다림 ${waitingCount}`);
  }
  if (workingCount > 0) {
    parts.push(`일함 ${workingCount}`);
  }
  if (parts.length === 0) {
    return "에이전트 사무실 — 쉬는 중";
  }
  return `에이전트 사무실 — ${parts.join(" · ")}`;
}

export interface TrayDisplay {
  readonly state: TrayState;
  readonly tooltip: string;
}

/**
 * `previous`와 같은 상태·툴팁이면 `null`(건너뜀) — 바뀔 때만 아이콘·툴팁을 다시 그리게.
 * 접착(`tray.ts`)이 서버 구독 콜백마다 부른다.
 */
export function nextTrayDisplay(
  previous: TrayDisplay | null,
  agents: readonly AgentView[],
  server: ServerHostState,
): TrayDisplay | null {
  const next: TrayDisplay = {
    state: trayStateOf(agents, server),
    tooltip: trayTooltip(agents, server),
  };
  if (
    previous !== null &&
    previous.state === next.state &&
    previous.tooltip === next.tooltip
  ) {
    return null;
  }
  return next;
}
