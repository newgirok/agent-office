/**
 * 감독 — 팀 구역 배정 연결(설계 §3.6, Review Focus 5). 자리는 `team-seating`이
 * 정하고, 감독은 그 결과로 보이기·숨기기·문에서 다시 등장을 잇는다.
 */

import { describe, expect, it } from "vitest";
import { createDirector } from "./director.ts";
import {
  agent,
  at,
  frameOf,
  isWalking,
  tickUntil,
} from "./director-test-kit.ts";
import { DESKS, DOOR, ZONE_SLOTS } from "./office-layout.ts";

const SEAT_0 = DESKS[0]?.seat ?? DOOR;

describe("createDirector — 팀 구역(설계 §3.6)", () => {
  it("같은 folder 25명 — 보이는 프레임 6개, board().zones[0]은 hidden 19", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents(
      Array.from({ length: 25 }, (_, i) =>
        agent(`k${i}`, { sessionId: `k${i}` }),
      ),
    );
    const frames = director.tick(0);
    expect(frames.filter((f) => f.visible).length).toBe(6);
    expect(director.board().zones[0]).toEqual({
      name: "app",
      hidden: 19,
      hiddenWaiting: false,
    });
  });

  it("팀 5개 — 5번째 팀은 visible:false, board().hiddenTeams 1", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents(
      ["a", "b", "c", "d", "e"].map((f) =>
        agent(f, { sessionId: f, folder: f }),
      ),
    );
    const frames = director.tick(0);
    expect(frameOf(frames, "e").visible).toBe(false);
    expect(director.board().hiddenTeams).toBe(1);
  });

  it("보이던 팀이 숨겨진 뒤 사라지면 그 틱에 바로 프레임에서 빠진다(퇴장 걷기 없음)", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    const abcd = ["a", "b", "c", "d"].map((f) =>
      agent(f, { sessionId: f, folder: f, updatedAt: f === "a" ? 1 : 100 }),
    );
    director.setAgents(abcd);
    director.tick(0);
    director.setAgents([
      ...abcd,
      agent("e", {
        sessionId: "e",
        folder: "e",
        status: "waiting",
        updatedAt: 5,
      }),
    ]);
    const afterSwap = director.tick(50);
    expect(frameOf(afterSwap, "a").visible).toBe(false);

    director.setAgents([
      ...abcd.filter((v) => v.key !== "a"),
      agent("e", {
        sessionId: "e",
        folder: "e",
        status: "waiting",
        updatedAt: 5,
      }),
    ]);
    const frames = director.tick(100);
    expect(frames.some((f) => f.key === "a")).toBe(false);
  });

  it("조용한 팀이 숨겨지면 구역 칸이 풀려 새 팀이 그 자리를 쓴다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    const base = (searching: boolean) => [
      agent("a1", { sessionId: "a1", folder: "a", updatedAt: 1 }),
      agent("a2", {
        sessionId: "a1",
        agentId: "x",
        agentType: "general-purpose",
        folder: "a",
        updatedAt: 1,
        activity: searching ? "search" : "edit",
      }),
      agent("b1", { sessionId: "b1", folder: "b", updatedAt: 100 }),
      agent("c1", { sessionId: "c1", folder: "c", updatedAt: 100 }),
      agent("d1", { sessionId: "d1", folder: "d", updatedAt: 100 }),
    ];
    director.setAgents(base(false));
    director.tick(0);

    director.setAgents(base(true));
    const walking = tickUntil(director, 0, (frames) =>
      isWalking(frameOf(frames, "a2")),
    );

    director.setAgents([
      ...base(true),
      agent("e1", {
        sessionId: "e1",
        folder: "e",
        status: "waiting",
        updatedAt: 5,
      }),
    ]);
    const evicted = director.tick(walking.now + 10);
    expect(frameOf(evicted, "a1").visible).toBe(false);
    expect(frameOf(evicted, "a2").visible).toBe(false);

    director.setAgents([
      ...base(true),
      agent("e1", {
        sessionId: "e1",
        folder: "e",
        status: "waiting",
        updatedAt: 5,
      }),
      agent("e2", {
        sessionId: "e1",
        agentId: "y",
        agentType: "general-purpose",
        folder: "e",
        activity: "search",
      }),
    ]);
    const atLibrary = tickUntil(
      director,
      walking.now + 10,
      (frames) => frameOf(frames, "e2").pose === "stand-shelf",
    );
    expect(at(frameOf(atLibrary.frames, "e2"))).toEqual(ZONE_SLOTS.library[0]);
  });

  it("숨었던 팀이 다시 보이면 문에서 시작하고, 기다리는 멤버는 걷는 동안 알림 표시", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    // b·c·d도 급함 1 이상으로 둬 하스테리시스가 숨은 a를 먼저 불러들이지
    // 않게 한다 — a는 "다른 팀이 모두 빠져" 생긴 빈 구역으로만 돌아온다.
    const others = ["b1", "c1", "d1"].map((f) =>
      agent(f, {
        sessionId: f,
        folder: f,
        status: "waiting",
        updatedAt: 100,
      }),
    );
    const a1 = agent("a1", { sessionId: "a1", folder: "a", updatedAt: 1 });
    const a2Quiet = agent("a2", {
      sessionId: "a1",
      agentId: "x",
      agentType: "general-purpose",
      folder: "a",
      updatedAt: 1,
    });
    const a2Waiting = { ...a2Quiet, status: "waiting" as const };
    const e1 = agent("e1", {
      sessionId: "e1",
      folder: "e",
      status: "waiting",
      updatedAt: 5,
    });

    director.setAgents([a1, a2Quiet, ...others]);
    director.tick(0);

    director.setAgents([a1, a2Quiet, ...others, e1]);
    director.tick(50);
    expect(frameOf(director.tick(60), "a1").visible).toBe(false);

    // 숨은 동안 a2가 waiting이 된다.
    director.setAgents([a1, a2Waiting, ...others, e1]);
    director.tick(100);

    // 다른 팀이 모두 빠져 A가 다시 보인다.
    director.setAgents([a1, a2Waiting]);
    const first = director.tick(150);
    expect(at(frameOf(first, "a1"))).toEqual(DOOR);
    expect(frameOf(first, "a1").visible).toBe(true);

    const walking = tickUntil(director, 150, (frames) =>
      isWalking(frameOf(frames, "a1")),
    );
    expect(isWalking(frameOf(walking.frames, "a1"))).toBe(true);
    const a2Frame = frameOf(walking.frames, "a2");
    expect(a2Frame.icon).toBe("alert");
    expect(a2Frame.monitor).toBe("alert");
  });

  it("reducedMotion이면 다시 보인 첫 tick에 바로 자기 자리", () => {
    const director = createDirector({ now: 0, reducedMotion: true });
    const a1 = agent("a1", { sessionId: "a1", folder: "a", updatedAt: 1 });
    const others = ["b1", "c1", "d1"].map((f) =>
      agent(f, { sessionId: f, folder: f, updatedAt: 100 }),
    );
    director.setAgents([a1, ...others]);
    director.tick(0);

    director.setAgents([
      a1,
      ...others,
      agent("e1", {
        sessionId: "e1",
        folder: "e",
        status: "waiting",
        updatedAt: 5,
      }),
    ]);
    director.tick(10);
    expect(frameOf(director.tick(20), "a1").visible).toBe(false);

    director.setAgents([a1]);
    const frame = frameOf(director.tick(30), "a1");
    expect(frame.visible).toBe(true);
    expect(at(frame)).toEqual(SEAT_0);
  });
});
