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

    // c는 zone 2(머리) — e가 그 자리를 그대로 물려받는다.
    expect(seatOf(state2, "e")).toEqual({ kind: "desk", deskId: 12 });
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
    expect(seatOf(state2, "e")).toEqual({ kind: "desk", deskId: 12 });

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

  it("숨은 waiting 팀이 둘이면 처음 본 순서가 아니라 먼저 기다리기 시작한 팀이 들어간다", () => {
    // 1) a~d 자리를 잡고, 2) a~d를 failed로(V 없음) 만들면서 f를 새로
    //    들여보낸다 — f의 "처음 본 순서"가 e보다 앞선다. 3) e가 먼저
    //    waiting이 되고, 4) 그다음 f가 waiting이 된다 — "기다리기 시작한
    //    순서"는 e가 앞선다. 이 둘이 반대이므로, 바꾸기가 처음 본 순서가
    //    아니라 기다리기 시작한 순서를 쓰는지를 가른다.
    const state1 = assignTeams(fourQuietTeams(), EMPTY_TEAM_STATE);

    const allFailedWithF = [
      main("a", "a", "failed", 100),
      main("b", "b", "failed", 100),
      main("c", "c", "failed", 100),
      main("d", "d", "failed", 100),
      main("f", "f", "working", 100),
    ];
    const state2 = assignTeams(allFailedWithF, state1);
    expect(seatOf(state2, "f")).toEqual({ kind: "hidden" }); // 구역 4개가 다 차 있다.

    const eWaitsFirst = [...allFailedWithF, main("e", "e", "waiting", 100)];
    const state3 = assignTeams(eWaitsFirst, state2);
    expect(seatOf(state3, "e")).toEqual({ kind: "hidden" }); // 아직 V가 없다.

    const bothWaiting = eWaitsFirst.map((agent) =>
      agent.key === "f" ? main("f", "f", "waiting", 100) : agent,
    );
    const state4 = assignTeams(bothWaiting, state3);
    expect(seatOf(state4, "e")).toEqual({ kind: "hidden" }); // 여전히 V가 없다.
    expect(seatOf(state4, "f")).toEqual({ kind: "hidden" });

    // c가 조용해져 V가 생긴다 — e가 c의 자리(zone 2, 머리)로 들어간다.
    const cGoesQuiet = bothWaiting.map((agent) =>
      agent.key === "c" ? main("c", "c", "working", 1) : agent,
    );
    const state5 = assignTeams(cGoesQuiet, state4);

    expect(seatOf(state5, "e")).toEqual({ kind: "desk", deskId: 12 });
    expect(seatOf(state5, "f")).toEqual({ kind: "hidden" });
    expect(seatOf(state5, "c")).toEqual({ kind: "hidden" });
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
