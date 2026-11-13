// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { App, parseDemoMode } from "./app.tsx";
import type { OfficeStore } from "./lib/office/office-store.ts";

// 테스트에서는 pixi.js를 읽지 않는다 — 기본 렌더러 모듈을 가짜로 바꾼다.
vi.mock("./lib/render/pixi-renderer.ts", () => ({
  mountPixiRenderer: () =>
    Promise.resolve({
      draw: () => {},
      setScale: () => {},
      ticker: { add: () => {}, start: () => {}, stop: () => {}, started: true },
      destroy: () => {},
    }),
}));

const demoAgent: AgentView = {
  key: "demo",
  sessionId: "demo",
  agentId: null,
  agentType: null,
  folder: "demo",
  branch: null,
  status: "idle",
  waitingReason: null,
  activity: null,
  bubble: "",
  updatedAt: 0,
  latencyMs: null,
};

const demoSnapshot = { connection: "open" as const, agents: [demoAgent] };

// app.tsx가 데모 쿼리일 때 동적 import하는 모듈 — 실제 데모 데이터 없이 흉내만.
// (getSnapshot은 매번 같은 객체를 돌려줘야 한다 — useSyncExternalStore 계약.)
vi.mock("./lib/office/demo-store.ts", () => ({
  createDemoStore: (): OfficeStore => ({
    subscribe: () => () => {},
    getSnapshot: () => demoSnapshot,
  }),
}));

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
});

const fakeAgent: AgentView = {
  key: "s1",
  sessionId: "s1",
  agentId: null,
  agentType: null,
  folder: "office",
  branch: "main",
  status: "idle",
  waitingReason: null,
  activity: null,
  bubble: "쉬는 중",
  updatedAt: 0,
  latencyMs: null,
};

const fakeSnapshot = { connection: "open" as const, agents: [fakeAgent] };

function fakeStore(): OfficeStore {
  return {
    subscribe: () => () => {},
    getSnapshot: () => fakeSnapshot,
  };
}

it("제목·사무실 아래에 접힌 글 목록을 함께 그린다", async () => {
  render(<App store={fakeStore()} />);
  await act(async () => {});

  expect(screen.getByText("agent-office")).toBeDefined();
  const details = screen.getByText("쉬는 중").closest("details");
  expect(details?.open).toBe(false);
});

it("parseDemoMode: demo=all·cycle만 모드로 읽고 그 밖은 null", () => {
  expect(parseDemoMode("?demo=all")).toBe("all");
  expect(parseDemoMode("?demo=cycle")).toBe("cycle");
  expect(parseDemoMode("")).toBeNull();
  expect(parseDemoMode("?demo=other")).toBeNull();
});

it("store prop이 없고 ?demo=cycle이면 데모 스토어를 불러와 연결 줄에 데모가 보인다", async () => {
  window.history.pushState({}, "", "/?demo=cycle");
  render(<App />);
  await act(async () => {});

  expect(screen.getByRole("status").textContent).toBe("연결됨 · 데모");
});

it("store prop이 있으면 ?demo가 있어도 그 store를 그대로 쓴다(데모 표시 없음)", async () => {
  window.history.pushState({}, "", "/?demo=cycle");
  render(<App store={fakeStore()} />);
  await act(async () => {});

  expect(screen.getByRole("status").textContent).toBe("연결됨");
});
