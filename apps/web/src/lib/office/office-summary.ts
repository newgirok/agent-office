/**
 * 모아 보기 — 제목 띠 칩·창 제목에 쓸 기다림·막힘·숨은 팀 수를 센다(순수 함수,
 * React 없음). 설계 §5.3 `waitingTitle`을 대신한다(Task 15).
 */

import type { AgentView } from "@agent-office/shared/screen";

export interface StatusCounts {
  readonly waiting: number;
  readonly failed: number;
}

export interface HiddenTeams {
  readonly count: number;
  readonly waiting: boolean;
}

export const NO_HIDDEN_TEAMS: HiddenTeams = { count: 0, waiting: false };

export type SummaryKind = "waiting" | "failed" | "hidden" | "hidden-waiting";

export interface SummaryPart {
  readonly kind: SummaryKind;
  readonly text: string;
}

/** 숨은 팀 행(사무실에 자리가 없어 보드에만 뜨는 행) 포함 전체를 센다. */
export function countStatuses(agents: readonly AgentView[]): StatusCounts {
  let waiting = 0;
  let failed = 0;
  for (const agent of agents) {
    if (agent.status === "waiting") waiting += 1;
    else if (agent.status === "failed") failed += 1;
  }
  return { waiting, failed };
}

export function summaryParts(
  counts: StatusCounts,
  hidden: HiddenTeams,
): readonly SummaryPart[] {
  const parts: SummaryPart[] = [];
  if (counts.waiting > 0) {
    parts.push({ kind: "waiting", text: `기다림 ${counts.waiting}` });
  }
  if (counts.failed > 0) {
    parts.push({ kind: "failed", text: `막힘 ${counts.failed}` });
  }
  if (hidden.count > 0) {
    parts.push(
      hidden.waiting
        ? { kind: "hidden-waiting", text: `숨은 팀 ${hidden.count}(기다림)` }
        : { kind: "hidden", text: `숨은 팀 ${hidden.count}` },
    );
  }
  return parts;
}

export function windowTitle(base: string, counts: StatusCounts): string {
  const bits: string[] = [];
  if (counts.waiting > 0) bits.push(`기다림 ${counts.waiting}`);
  if (counts.failed > 0) bits.push(`막힘 ${counts.failed}`);
  return bits.length === 0 ? base : `(${bits.join(" · ")}) ${base}`;
}
