import { expect, it } from "vitest";
import { classifyTool, summarizeTool } from "@agent-office/shared";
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

it("recordAgents — 같은 글 A를 updatedAt만 다르게 두 번(사이에 빈 글) → 2줄 (같은 명령 두 번)", () => {
  let history = recordAgents(EMPTY, [agent("a", "working", "A", 1000)]);
  history = recordAgents(history, [agent("a", "working", "", 1500)]);
  history = recordAgents(history, [agent("a", "working", "A", 2000)]);
  expect(history.get("a")).toEqual([
    { at: 1000, status: "working", text: "A" },
    { at: 2000, status: "working", text: "A" },
  ]);
});

it("recordAgents — 같은 행(글·updatedAt 둘 다 같음)이 snapshot으로 다시 옴 → 1줄 그대로, 같은 Map", () => {
  const first = recordAgents(EMPTY, [agent("a", "working", "A", 1000)]);
  const second = recordAgents(first, [agent("a", "working", "A", 1000)]);
  expect(second).toBe(first);
  expect(second.get("a")).toEqual([{ at: 1000, status: "working", text: "A" }]);
});

// 실제 순서 재생 — 서버 상태 기계(apps/server/src/state.ts)가 PreToolUse→PostToolUse→
// 다음 PreToolUse에서 내는 upsert를 손으로 흘린다. apps/web은 apps/server를 의존성으로
// 선언하지 않아(workspace 경계) createOfficeState를 직접 부르지 않고, state.ts가 실제로
// 쓰는 shared 함수(classifyTool·summarizeTool)로 같은 글을 손으로 만든다(state.ts
// workingOnTool 그대로): PreToolUse는 status "working"·activity classifyTool(도구)·
// bubbleText summarizeTool(도구, 입력)로 upsert하고, PostToolUse는 글 없는(think) upsert로
// 덮는다(BUBBLE.think = "").
it("recordAgents — 실제 순서 재생(PreToolUse→PostToolUse→다음 PreToolUse): 도구 한 번에 줄 하나", () => {
  const toolName = "Bash";
  const input = { command: "pnpm test" };
  const bubbleText = summarizeTool(toolName, input);
  const activity = classifyTool(toolName);

  function toolAgent(
    status: AgentView["status"],
    bubble: string,
    at: number,
  ): AgentView {
    return {
      key: "s",
      sessionId: "s",
      agentId: null,
      agentType: null,
      folder: "app",
      branch: null,
      status,
      waitingReason: null,
      activity: bubble === "" ? "think" : activity,
      bubble,
      updatedAt: at,
      latencyMs: null,
    };
  }

  let history: HistoryMap = EMPTY;
  // PreToolUse(1차) — state.ts workingOnTool.
  history = recordAgents(history, [toolAgent("working", bubbleText, 1000)]);
  // PostToolUse — state.ts BUBBLE.think = "".
  history = recordAgents(history, [toolAgent("working", "", 1200)]);
  // 다음 PreToolUse(같은 도구를 다시 부름, 2차) — 같은 bubbleText가 다시 온다.
  history = recordAgents(history, [toolAgent("working", bubbleText, 1400)]);

  // 도구를 두 번 불렀으니 두 줄 — 글이 같아도 updatedAt(도구 호출마다 다름)이
  // 다르면 좁히지 않고도 줄이 하나씩 늘어난다(PostToolUse의 think는 빈 글이라
  // 걸러져 사이에 끼지 않는다). 좁히기(설계 §3.3)는 필요 없었다 — 보고서에 이유.
  expect(history.get("s")).toEqual([
    { at: 1000, status: "working", text: bubbleText },
    { at: 1400, status: "working", text: bubbleText },
  ]);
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

  // 같은 행이 snapshot으로 다시 옴(다시 연결 등, updatedAt도 같음) — 줄이 두 번
  // 쌓이지 않고 알림도 없다.
  push([agent("a", "working", "읽는 중", 1)]);
  expect(notifications).toBe(1);
  expect(history.getSnapshot().get("a")).toHaveLength(1);

  push([agent("a", "done", "끝", 3)]);
  expect(notifications).toBe(2);
  expect(history.getSnapshot().get("a")).toHaveLength(2);

  unsubscribe();
  history.destroy();
});

it("createAgentHistory — destroy() 뒤 store가 바뀌어도 기록·리스너가 그대로", () => {
  const { store, push } = createFakeStore([
    agent("a", "working", "읽는 중", 1),
  ]);
  const history = createAgentHistory(store);
  let notifications = 0;
  history.subscribe(() => {
    notifications += 1;
  });
  const before = history.getSnapshot();

  history.destroy();
  push([agent("a", "done", "끝", 2)]);

  expect(history.getSnapshot()).toBe(before);
  expect(notifications).toBe(0);
});
