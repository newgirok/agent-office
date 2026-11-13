import { expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { waitingTitle } from "./waiting-title.ts";

function agent(key: string, status: AgentView["status"]): AgentView {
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
    bubble: "",
    updatedAt: 0,
    latencyMs: null,
  };
}

it("기다리는 에이전트가 없으면 기본 제목 그대로", () => {
  expect(waitingTitle("base", [])).toBe("base");
  expect(waitingTitle("base", [agent("a", "working")])).toBe("base");
});

it("기다리는 에이전트가 n명이면 앞에 (기다림 n)을 붙인다", () => {
  const agents = [
    agent("a", "waiting"),
    agent("b", "idle"),
    agent("c", "waiting"),
  ];
  expect(waitingTitle("base", agents)).toBe("(기다림 2) base");
});
