// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { App } from "./app.tsx";
import type { OfficeStore } from "./lib/office/office-store.ts";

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

it("제목과 글 목록을 함께 그린다", () => {
  render(<App store={fakeStore()} />);

  expect(screen.getByText("agent-office")).toBeDefined();
  expect(screen.getByText("쉬는 중")).toBeDefined();
});
