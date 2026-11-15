import { describe, expect, it } from "vitest";
import type { AgentView, Status } from "@agent-office/shared/screen";
import { SEATS_PER_ZONE } from "./office-layout.ts";
import {
  EMPTY_TEAM_STATE,
  assignTeams,
  boardOf,
  seatOf,
} from "./team-seating.ts";

function main(
  key: string,
  folder: string,
  status: Status = "working",
  updatedAt = 0,
): AgentView {
  return {
    key,
    sessionId: key,
    agentId: null,
    agentType: null,
    folder,
    branch: null,
    status,
    waitingReason: null,
    activity: null,
    bubble: "",
    updatedAt,
    latencyMs: null,
  };
}

describe("assignTeams/seatOf/boardOf — 구역 채움", () => {
  it("팀 4개는 온 순서로 구역 0~3, 5번째 팀은 숨기고 hiddenTeams 1", () => {
    const agents = ["a", "b", "c", "d", "e"].map((f) => main(f, f));
    const state = assignTeams(agents, EMPTY_TEAM_STATE);

    expect(seatOf(state, "a")).toEqual({ kind: "desk", deskId: 0 });
    expect(seatOf(state, "b")).toEqual({
      kind: "desk",
      deskId: SEATS_PER_ZONE,
    });
    expect(seatOf(state, "d")).toEqual({
      kind: "desk",
      deskId: 3 * SEATS_PER_ZONE,
    });
    expect(seatOf(state, "e")).toEqual({ kind: "hidden" });

    const board = boardOf(state);
    expect(board.hiddenTeams).toBe(1);
    expect(board.zones[0]).toEqual({
      name: "a",
      hidden: 0,
      hiddenWaiting: false,
    });
  });

  it("구역 1의 머리 리드는 deskId 6", () => {
    const agents = ["a", "b"].map((f) => main(f, f));
    const state = assignTeams(agents, EMPTY_TEAM_STATE);
    expect(seatOf(state, "b")).toEqual({ kind: "desk", deskId: 6 });
  });

  it("모르는 key는 hidden", () => {
    const state = assignTeams([main("a", "a")], EMPTY_TEAM_STATE);
    expect(seatOf(state, "nobody")).toEqual({ kind: "hidden" });
  });

  it("한 팀이 모두 빠지면, 숨은 팀 중 failed 팀이 더 먼저 온 idle 팀보다 먼저 앉는다", () => {
    const four = ["a", "b", "c", "d"].map((f) => main(f, f));
    const state1 = assignTeams(four, EMPTY_TEAM_STATE);

    // d가 빠져 구역 3이 비고, idle(e)·failed(f)가 동시에 새로 나타난다.
    // e가 배열에서 먼저지만 급함(failed=1 > idle=0)이 더 세다.
    const next = [
      main("a", "a"),
      main("b", "b"),
      main("c", "c"),
      main("e", "e", "idle"),
      main("f", "f", "failed"),
    ];
    const state2 = assignTeams(next, state1);

    expect(seatOf(state2, "f")).toEqual({
      kind: "desk",
      deskId: 3 * SEATS_PER_ZONE,
    });
    expect(seatOf(state2, "e")).toEqual({ kind: "hidden" });
    expect(boardOf(state2).hiddenTeams).toBe(1);
  });

  it("7명 팀 — 숨은 1명 waiting, 앉은 멤버 모두 waiting → zones[0]", () => {
    const members: AgentView[] = [
      main("lead", "a"),
      ...["m1", "m2", "m3", "m4", "m5"].map((k) => ({
        ...main(k, "a", "waiting"),
        sessionId: "lead",
        agentId: k,
        agentType: "general-purpose",
      })),
      {
        ...main("m6", "a", "waiting"),
        sessionId: "lead",
        agentId: "m6",
        agentType: "general-purpose",
      },
    ];
    const state = assignTeams(members, EMPTY_TEAM_STATE);
    const board = boardOf(state);
    expect(board.zones[0]).toEqual({
      name: "a",
      hidden: 1,
      hiddenWaiting: true,
    });
  });
});
