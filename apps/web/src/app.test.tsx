// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { App } from "./app.tsx";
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

afterEach(cleanup);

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
