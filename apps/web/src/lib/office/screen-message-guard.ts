/**
 * `ScreenMessage` 모양 검사 — 설계 §3.6.
 *
 * Zod 없이 손으로 쓴 타입 가드(1단계 설계 §4.6: 화면 번들에 Zod를 넣지 않음).
 * 허용 값 목록은 `@agent-office/shared/screen`의 상수(`STATUSES`·
 * `ACTIVITIES`)를 그대로 쓴다. `WaitingReason`은 shared에 상수 배열이 없어
 * 여기서 `Record`로 두고 타입이 빠지면 컴파일이 깨지게 한다.
 */

import {
  ACTIVITIES,
  STATUSES,
  type AgentView,
  type ScreenMessage,
  type WaitingReason,
} from "@agent-office/shared/screen";

const WAITING_REASONS: Record<WaitingReason, true> = {
  permission: true,
  question: true,
};

const STATUS_SET = new Set<string>(STATUSES);
const ACTIVITY_SET = new Set<string>(ACTIVITIES);
const WAITING_REASON_SET = new Set<string>(Object.keys(WAITING_REASONS));

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}

function isAgentView(value: unknown): value is AgentView {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    isString(v.key) &&
    isString(v.sessionId) &&
    (v.agentId === null || isString(v.agentId)) &&
    (v.agentType === null || isString(v.agentType)) &&
    isString(v.folder) &&
    (v.branch === null || isString(v.branch)) &&
    isString(v.status) &&
    STATUS_SET.has(v.status) &&
    (v.waitingReason === null ||
      (isString(v.waitingReason) && WAITING_REASON_SET.has(v.waitingReason))) &&
    (v.activity === null ||
      (isString(v.activity) && ACTIVITY_SET.has(v.activity))) &&
    isString(v.bubble) &&
    isNumber(v.updatedAt) &&
    (v.latencyMs === null || isNumber(v.latencyMs))
  );
}

export function toScreenMessage(raw: unknown): ScreenMessage | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const v = raw as Record<string, unknown>;

  if (v.type === "snapshot") {
    if (!Array.isArray(v.agents)) {
      return null;
    }
    return { type: "snapshot", agents: v.agents.filter(isAgentView) };
  }

  if (v.type === "upsert") {
    if (!isAgentView(v.agent)) {
      return null;
    }
    return { type: "upsert", agent: v.agent };
  }

  if (v.type === "remove") {
    if (!isString(v.key)) {
      return null;
    }
    return { type: "remove", key: v.key };
  }

  return null;
}
