import { expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import {
  countStatuses,
  NO_HIDDEN_TEAMS,
  summaryParts,
  windowTitle,
} from "./office-summary.ts";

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

it("countStatuses — waiting·failed 수를 센다(숨은 팀 행 포함 전체)", () => {
  const agents = [
    agent("a", "waiting"),
    agent("b", "waiting"),
    agent("c", "waiting"),
    agent("d", "failed"),
    agent("e", "working"),
    agent("f", "working"),
  ];
  expect(countStatuses(agents)).toEqual({ waiting: 3, failed: 1 });
});

it("summaryParts — 기다림·막힘·숨은 팀 순서, 0은 뺀다", () => {
  expect(
    summaryParts({ waiting: 3, failed: 1 }, { count: 2, waiting: true }),
  ).toEqual([
    { kind: "waiting", text: "기다림 3", short: "!3" },
    { kind: "failed", text: "막힘 1", short: "×1" },
    { kind: "hidden-waiting", text: "숨은 팀 2(기다림)", short: "!+2팀" },
  ]);
});

it("summaryParts — 숨은 팀이 기다리지 않으면 kind는 hidden", () => {
  expect(
    summaryParts({ waiting: 0, failed: 0 }, { count: 2, waiting: false }),
  ).toEqual([{ kind: "hidden", text: "숨은 팀 2", short: "+2팀" }]);
});

it("summaryParts — 모두 0이면 빈 배열", () => {
  expect(summaryParts({ waiting: 0, failed: 0 }, NO_HIDDEN_TEAMS)).toEqual([]);
});

it("windowTitle — 기다림만", () => {
  expect(windowTitle("에이전트 사무실", { waiting: 1, failed: 0 })).toBe(
    "(기다림 1) 에이전트 사무실",
  );
});

it("windowTitle — 기다림·막힘 둘 다", () => {
  expect(windowTitle("에이전트 사무실", { waiting: 2, failed: 1 })).toBe(
    "(기다림 2 · 막힘 1) 에이전트 사무실",
  );
});

it("windowTitle — 막힘만", () => {
  expect(windowTitle("에이전트 사무실", { waiting: 0, failed: 1 })).toBe(
    "(막힘 1) 에이전트 사무실",
  );
});

it("windowTitle — 둘 다 0이면 그대로", () => {
  expect(windowTitle("에이전트 사무실", { waiting: 0, failed: 0 })).toBe(
    "에이전트 사무실",
  );
});
