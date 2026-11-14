import { describe, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared";
import type { ServerHostState } from "./server-host.ts";
import {
  nextTrayDisplay,
  trayStateOf,
  trayTooltip,
  type TrayDisplay,
} from "./tray-state.ts";

const RUNNING: ServerHostState = { kind: "running", port: 4280 };
const PORT_IN_USE: ServerHostState = { kind: "port-in-use", port: 4280 };
const FAILED: ServerHostState = {
  kind: "failed",
  message: "서버를 시작하지 못했어요",
};

function agent(status: AgentView["status"]): AgentView {
  return {
    key: `${status}-1`,
    sessionId: "s1",
    agentId: null,
    agentType: null,
    folder: "repo",
    branch: null,
    status,
    waitingReason: null,
    activity: null,
    bubble: "",
    updatedAt: 0,
    latencyMs: null,
  };
}

describe("trayStateOf", () => {
  it("서버가 running이 아니면 error — waiting이 있어도", () => {
    expect(trayStateOf([agent("waiting")], PORT_IN_USE)).toBe("error");
    expect(trayStateOf([], FAILED)).toBe("error");
  });

  it("waiting이 하나라도 있으면 waiting", () => {
    expect(trayStateOf([agent("working"), agent("waiting")], RUNNING)).toBe(
      "waiting",
    );
  });

  it("waiting 없고 working이 있으면 working", () => {
    expect(trayStateOf([agent("idle"), agent("working")], RUNNING)).toBe(
      "working",
    );
  });

  it("둘 다 없으면 none", () => {
    expect(trayStateOf([agent("idle"), agent("done")], RUNNING)).toBe("none");
    expect(trayStateOf([], RUNNING)).toBe("none");
  });
});

describe("trayTooltip", () => {
  it("기다림·일함 수를 함께 보인다", () => {
    expect(
      trayTooltip(
        [agent("waiting"), agent("waiting"), agent("working")],
        RUNNING,
      ),
    ).toBe("에이전트 사무실 — 기다림 2 · 일함 1");
  });

  it("아무도 없으면 쉬는 중", () => {
    expect(trayTooltip([], RUNNING)).toBe("에이전트 사무실 — 쉬는 중");
    expect(trayTooltip([agent("idle")], RUNNING)).toBe(
      "에이전트 사무실 — 쉬는 중",
    );
  });

  it("포트 충돌이면 포트 번호를 보인다", () => {
    expect(trayTooltip([], PORT_IN_USE)).toBe(
      "에이전트 사무실 — 4280 포트를 다른 프로그램이 쓰고 있어요",
    );
  });

  it("서버 시작 실패면 고정 문구", () => {
    expect(trayTooltip([agent("waiting")], FAILED)).toBe(
      "에이전트 사무실 — 서버를 시작하지 못했어요",
    );
  });
});

describe("nextTrayDisplay", () => {
  it("이전이 없으면 항상 새 값", () => {
    const next = nextTrayDisplay(null, [], RUNNING);
    expect(next).toEqual({
      state: "none",
      tooltip: "에이전트 사무실 — 쉬는 중",
    });
  });

  it("상태·툴팁이 같으면 null(건너뜀)", () => {
    const first = nextTrayDisplay(null, [], RUNNING) as TrayDisplay;
    expect(nextTrayDisplay(first, [agent("idle")], RUNNING)).toBeNull();
  });

  it("상태가 바뀌면 새 값", () => {
    const first = nextTrayDisplay(null, [], RUNNING) as TrayDisplay;
    expect(nextTrayDisplay(first, [agent("waiting")], RUNNING)).toEqual({
      state: "waiting",
      tooltip: "에이전트 사무실 — 기다림 1",
    });
  });

  it("상태는 같아도 툴팁(개수)이 바뀌면 새 값", () => {
    const first = nextTrayDisplay(
      null,
      [agent("waiting")],
      RUNNING,
    ) as TrayDisplay;
    expect(
      nextTrayDisplay(first, [agent("waiting"), agent("waiting")], RUNNING),
    ).toEqual({ state: "waiting", tooltip: "에이전트 사무실 — 기다림 2" });
  });
});
