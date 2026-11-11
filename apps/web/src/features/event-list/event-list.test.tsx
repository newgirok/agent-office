// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import type { OfficeStore } from "../../lib/office/office-store.ts";
import { EventList } from "./event-list.tsx";

afterEach(cleanup);

function storeWith(agents: AgentView[]): OfficeStore {
  const snapshot = { connection: "open" as const, agents };
  return {
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
  };
}

function agent(overrides: Partial<AgentView>): AgentView {
  return {
    key: "k",
    sessionId: "s",
    agentId: null,
    agentType: null,
    folder: "folder",
    branch: "main",
    status: "idle",
    waitingReason: null,
    activity: null,
    bubble: "쉬는 중",
    updatedAt: 0,
    latencyMs: null,
    ...overrides,
  };
}

it("세션별로 묶어서 보여준다", () => {
  const agents = [
    agent({ key: "a", sessionId: "s1", folder: "office-a", branch: "main" }),
    agent({ key: "b", sessionId: "s2", folder: "office-b", branch: "dev" }),
  ];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.querySelectorAll("h2")).toHaveLength(2);
});

it("말풍선 글은 텍스트로만 그린다 — img 태그가 만들어지지 않는다", () => {
  const malicious = "<img src=x onerror=alert(1)>";
  const agents = [agent({ bubble: malicious })];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.textContent).toContain(malicious);
  expect(container.querySelector("img")).toBeNull();
});

it("지연을 ms 단위로 보여준다", () => {
  const agents = [agent({ latencyMs: 123 })];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.textContent).toContain("123ms");
});
