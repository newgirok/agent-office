/**
 * 기록 — 이어지는 기다림은 한 줄(최종 리뷰 Ruling 6). 서버는 질문 창 하나에
 * PreToolUse(AskUserQuestion)와 PermissionRequest(AskUserQuestion)를, 승인 창 하나에
 * PermissionRequest와 Notification(permission_prompt)을 같은 말풍선 글·더 새 `updatedAt`으로
 * 연달아 보낼 수 있다. 바로 앞 줄과 글이 같고 둘 다 기다림이면 같은 기다림이 이어진
 * 것이라 더하지 않는다. 일하는 줄은 지금 규칙(글·`updatedAt` 둘 다 같을 때만) 그대로.
 * `agent-history.test.ts`가 250줄에 닿아 나눴다.
 */

import { expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { recordAgents, type HistoryMap } from "./agent-history.ts";

function agent(
  status: AgentView["status"],
  bubble: string,
  updatedAt: number,
  waitingReason: AgentView["waitingReason"] = null,
): AgentView {
  return {
    key: "a",
    sessionId: "a",
    agentId: null,
    agentType: null,
    folder: "app",
    branch: null,
    status,
    waitingReason,
    activity: null,
    bubble,
    updatedAt,
    latencyMs: null,
  };
}

const EMPTY: HistoryMap = new Map();

function replay(agents: readonly AgentView[]): HistoryMap {
  let history = EMPTY;
  for (const a of agents) history = recordAgents(history, [a]);
  return history;
}

it("질문 창 — PreToolUse 질문 upsert 뒤 PermissionRequest 질문 upsert(같은 글, 더 새 updatedAt) → 1줄", () => {
  const history = replay([
    agent("waiting", "답을 기다림", 100, "question"),
    agent("waiting", "답을 기다림", 150, "question"),
  ]);
  expect(history.get("a")).toEqual([
    { at: 100, status: "waiting", text: "답을 기다림" },
  ]);
});

it("승인 창 — PermissionRequest 뒤 Notification(같은 글, 더 새 updatedAt) → 1줄", () => {
  const history = replay([
    agent("working", "명령 실행 중", 10),
    agent("waiting", "승인 기다림: Bash", 20, "permission"),
    agent("waiting", "승인 기다림: Bash", 30, "permission"),
  ]);
  expect(history.get("a")).toEqual([
    { at: 10, status: "working", text: "명령 실행 중" },
    { at: 20, status: "waiting", text: "승인 기다림: Bash" },
  ]);
});

it("일하는 줄은 그대로 — 같은 명령 글이 updatedAt만 달라도 2줄", () => {
  const history = replay([
    agent("working", "pnpm test 실행 중", 10),
    agent("working", "pnpm test 실행 중", 20),
  ]);
  expect(history.get("a")).toHaveLength(2);
});

it("기다림 → 일함 → 같은 기다림 글 → 기다림 줄 2개(사이에 일한 줄이 있으면 새 기다림)", () => {
  const history = replay([
    agent("waiting", "승인 기다림: Bash", 10, "permission"),
    agent("working", "명령 실행 중", 20),
    agent("waiting", "승인 기다림: Bash", 30, "permission"),
  ]);
  expect(history.get("a")?.map((line) => line.status)).toEqual([
    "waiting",
    "working",
    "waiting",
  ]);
});
