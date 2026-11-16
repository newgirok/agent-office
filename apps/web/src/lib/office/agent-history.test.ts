import { expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { failureText } from "../render/failure-text.ts";
import type { OfficeStore } from "./office-store.ts";
import {
  createAgentHistory,
  HISTORY_MAX,
  recordAgents,
  type HistoryMap,
} from "./agent-history.ts";

function agent(
  key: string,
  status: AgentView["status"],
  bubble: string,
  updatedAt: number,
): AgentView {
  return {
    key,
    sessionId: key,
    agentId: null,
    agentType: null,
    folder: "app",
    branch: null,
    status,
    waitingReason: status === "waiting" ? "permission" : null,
    activity: null,
    bubble,
    updatedAt,
    latencyMs: null,
  };
}

const EMPTY: HistoryMap = new Map();

it("recordAgents — 빈 말풍선(일하는 중)은 줄을 안 만든다", () => {
  const next = recordAgents(EMPTY, [agent("a", "working", "", 1)]);
  expect(next.get("a")).toBeUndefined();
});

it("recordAgents — 바로 앞 줄과 같은 글이면 안 더하고, 안 바뀌면 같은 객체를 돌려준다", () => {
  const agents = [agent("a", "working", "읽는 중", 1)];
  const first = recordAgents(EMPTY, agents);
  const second = recordAgents(first, agents);
  expect(second).toBe(first);
  expect(first.get("a")).toEqual([
    { at: 1, status: "working", text: "읽는 중" },
  ]);
});

it("recordAgents — A→B→A는 세 줄(바로 앞 줄과만 비교)", () => {
  let history = recordAgents(EMPTY, [agent("a", "working", "A", 1)]);
  history = recordAgents(history, [agent("a", "working", "B", 2)]);
  history = recordAgents(history, [agent("a", "working", "A", 3)]);
  expect(history.get("a")).toEqual([
    { at: 1, status: "working", text: "A" },
    { at: 2, status: "working", text: "B" },
    { at: 3, status: "working", text: "A" },
  ]);
});

it("recordAgents — 11번째 줄이면 가장 오래된 것이 빠져 10줄", () => {
  let history: HistoryMap = EMPTY;
  for (let i = 1; i <= HISTORY_MAX + 1; i += 1) {
    history = recordAgents(history, [agent("a", "working", `줄${i}`, i)]);
  }
  const lines = history.get("a");
  expect(lines).toHaveLength(HISTORY_MAX);
  expect(lines?.[0]).toEqual({ at: 2, status: "working", text: "줄2" });
  expect(lines?.at(-1)).toEqual({
    at: HISTORY_MAX + 1,
    status: "working",
    text: `줄${HISTORY_MAX + 1}`,
  });
});

it("recordAgents — 목록에서 빠진 key는 지워진다", () => {
  const withA = recordAgents(EMPTY, [agent("a", "working", "A", 1)]);
  const withoutA = recordAgents(withA, [agent("b", "working", "B", 2)]);
  expect(withoutA.get("a")).toBeUndefined();
  expect(withoutA.get("b")).toEqual([{ at: 2, status: "working", text: "B" }]);
});

it("recordAgents — failed 막힘: server_error는 failureText와 같은 글", () => {
  const history = recordAgents(EMPTY, [
    agent("a", "failed", "막힘: server_error", 1),
  ]);
  expect(history.get("a")).toEqual([
    { at: 1, status: "failed", text: failureText("막힘: server_error") },
  ]);
});

it("recordAgents — waiting 빈 말풍선은 기다리는 중", () => {
  const history = recordAgents(EMPTY, [agent("a", "waiting", "", 1)]);
  expect(history.get("a")).toEqual([
    { at: 1, status: "waiting", text: "기다리는 중" },
  ]);
});

it("recordAgents — at은 updatedAt", () => {
  const history = recordAgents(EMPTY, [agent("a", "working", "X", 42)]);
  expect(history.get("a")?.[0]?.at).toBe(42);
});

function createFakeStore(initial: readonly AgentView[]): {
  store: OfficeStore;
  push: (agents: readonly AgentView[]) => void;
} {
  let agents = initial;
  const listeners = new Set<() => void>();
  const store: OfficeStore = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => ({ connection: "open", agents }),
  };
  function push(next: readonly AgentView[]): void {
    agents = next;
    for (const listener of listeners) listener();
  }
  return { store, push };
}

it("createAgentHistory — 스토어를 구독해 upsert 순서를 기록하고, 안 바뀌면 알리지 않는다", () => {
  const { store, push } = createFakeStore([agent("a", "working", "", 0)]);
  const history = createAgentHistory(store);
  let notifications = 0;
  const unsubscribe = history.subscribe(() => {
    notifications += 1;
  });

  push([agent("a", "working", "읽는 중", 1)]);
  expect(notifications).toBe(1);
  expect(history.getSnapshot().get("a")).toEqual([
    { at: 1, status: "working", text: "읽는 중" },
  ]);

  // 같은 글이 다시 옴(다시 연결 등) — 줄이 두 번 쌓이지 않고 알림도 없다.
  push([agent("a", "working", "읽는 중", 2)]);
  expect(notifications).toBe(1);
  expect(history.getSnapshot().get("a")).toHaveLength(1);

  push([agent("a", "done", "끝", 3)]);
  expect(notifications).toBe(2);
  expect(history.getSnapshot().get("a")).toHaveLength(2);

  unsubscribe();
  history.destroy();
});
