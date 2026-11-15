import { describe, expect, it } from "vitest";
import type { AgentView, Status } from "@agent-office/shared/screen";
import {
  EMPTY_TEAM_STATE,
  assignTeams,
  boardOf,
  seatOf,
} from "./team-seating.ts";
import type { TeamState } from "./team-seating.ts";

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

function fourQuietTeams(): AgentView[] {
  return ["a", "b", "c", "d"].map((f) => main(f, f, "working", 0));
}

describe("assignTeams — 바꾸기(히스테리시스)", () => {
  it("숨은 팀이 waiting이면 급함 0 팀 중 마지막이 가장 작은 팀과 바뀌고, 밀린 팀 key는 전부 hidden", () => {
    const four = fourQuietTeams();
    const state1 = assignTeams(four, EMPTY_TEAM_STATE);

    // c가 가장 오래 조용하다(updatedAt 최소) → 바뀌는 대상.
    const withQuietC = [
      main("a", "a", "working", 100),
      main("b", "b", "working", 100),
      main("c", "c", "working", 1),
      main("d", "d", "working", 100),
      main("e", "e", "waiting", 5),
    ];
    const state2 = assignTeams(withQuietC, state1);

    expect(seatOf(state2, "e")).not.toEqual({ kind: "hidden" });
    expect(seatOf(state2, "c")).toEqual({ kind: "hidden" });
    expect(boardOf(state2).hiddenTeams).toBe(1);
  });

  it("같은 마지막이면 늦게 온 팀이 바뀐다", () => {
    const state1 = assignTeams(fourQuietTeams(), EMPTY_TEAM_STATE);
    const withTie = [
      main("a", "a", "working", 5),
      main("b", "b", "working", 5),
      main("c", "c", "working", 5),
      main("d", "d", "working", 5),
      main("e", "e", "waiting", 0),
    ];
    const state2 = assignTeams(withTie, state1);
    // d가 가장 늦게 온(= teamOrder가 가장 큰) 보이는 팀이므로 바뀐다.
    expect(seatOf(state2, "d")).toEqual({ kind: "hidden" });
  });

  it("바뀌어 들어온 팀은 기다림이 끝나도 그대로 남는다", () => {
    const state1 = assignTeams(fourQuietTeams(), EMPTY_TEAM_STATE);
    const withWaiting = [
      main("a", "a", "working", 100),
      main("b", "b", "working", 100),
      main("c", "c", "working", 1),
      main("d", "d", "working", 100),
      main("e", "e", "waiting", 5),
    ];
    const state2 = assignTeams(withWaiting, state1);
    expect(seatOf(state2, "e")).not.toEqual({ kind: "hidden" });

    const doneWaiting = [
      main("a", "a", "working", 100),
      main("b", "b", "working", 100),
      main("c", "c", "working", 1),
      main("d", "d", "working", 100),
      main("e", "e", "working", 5),
    ];
    const state3 = assignTeams(doneWaiting, state2);
    expect(seatOf(state3, "e")).not.toEqual({ kind: "hidden" });
    expect(seatOf(state3, "c")).toEqual({ kind: "hidden" });
  });

  it("숨은 팀이 failed뿐이면 바뀌지 않는다", () => {
    const state1 = assignTeams(fourQuietTeams(), EMPTY_TEAM_STATE);
    const withFailed = [
      main("a", "a", "working", 100),
      main("b", "b", "working", 100),
      main("c", "c", "working", 1),
      main("d", "d", "working", 100),
      main("e", "e", "failed", 5),
    ];
    const state2 = assignTeams(withFailed, state1);
    expect(seatOf(state2, "e")).toEqual({ kind: "hidden" });
    expect(seatOf(state2, "c")).not.toEqual({ kind: "hidden" });
  });

  it("보이는 팀이 모두 급함 1 이상이면 바뀌지 않고 hiddenTeamsWaiting이 선다", () => {
    const busy = [
      main("a", "a", "waiting", 0),
      main("b", "b", "waiting", 0),
      main("c", "c", "waiting", 0),
      main("d", "d", "waiting", 0),
    ];
    const state1 = assignTeams(busy, EMPTY_TEAM_STATE);
    const withHidden = [...busy, main("e", "e", "waiting", 0)];
    const state2 = assignTeams(withHidden, state1);

    expect(seatOf(state2, "e")).toEqual({ kind: "hidden" });
    expect(boardOf(state2).hiddenTeamsWaiting).toBe(true);
  });

  it("숨은 waiting 팀이 둘이고 V가 하나면 먼저 기다린 팀이 들어간다", () => {
    const state1 = assignTeams(fourQuietTeams(), EMPTY_TEAM_STATE);
    // a·b·d는 급함 1(failed)로 바뀌어 V 후보에서 빠지고, c만 급함 0으로
    // 남아 e의 바뀌기 대상이 된다. e가 들어간 뒤로는 급함 0인 보이는 팀이
    // 하나도 없어, 나중에 기다리는 f는 바뀔 곳이 없다.
    const round1 = [
      main("a", "a", "failed", 100),
      main("b", "b", "failed", 100),
      main("c", "c", "working", 1),
      main("d", "d", "failed", 100),
      main("e", "e", "waiting", 5),
    ];
    const state2 = assignTeams(round1, state1);
    expect(seatOf(state2, "e")).not.toEqual({ kind: "hidden" });
    expect(seatOf(state2, "c")).toEqual({ kind: "hidden" });

    const round2 = [...round1, main("f", "f", "waiting", 5)];
    const state3 = assignTeams(round2, state2);

    expect(seatOf(state3, "e")).not.toEqual({ kind: "hidden" });
    expect(seatOf(state3, "f")).toEqual({ kind: "hidden" });
  });

  it("같은 입력을 100번 넣어도, 순서만 바꿔 넣어도 seatOf·boardOf가 그대로", () => {
    const base: AgentView[] = [
      main("a", "a", "working", 100),
      main("b", "b", "working", 100),
      main("c", "c", "working", 1),
      main("d", "d", "working", 100),
      main("e", "e", "waiting", 5),
    ];
    let state: TeamState = assignTeams(fourQuietTeams(), EMPTY_TEAM_STATE);
    state = assignTeams(base, state);

    const settledSeats = ["a", "b", "c", "d", "e"].map((k) => seatOf(state, k));
    const settledBoard = boardOf(state);

    for (let i = 0; i < 100; i += 1) {
      const shuffled = i % 2 === 0 ? base : [...base].reverse();
      state = assignTeams(shuffled, state);
      const seats = ["a", "b", "c", "d", "e"].map((k) => seatOf(state, k));
      expect(seats).toEqual(settledSeats);
      expect(boardOf(state)).toEqual(settledBoard);
    }
  });
});
