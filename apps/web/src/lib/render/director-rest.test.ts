/**
 * 감독 — 차례가 끝난 리드의 쉬기(설계 §3.7). `wallClock`을 가짜로 주입해
 * 시계를 직접 돌리고, `tick`의 그리기 시각(`now`)은 따로 움직인다.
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
import { samePoint } from "./movement.ts";
import { DESKS, DOOR, REST_SLOTS } from "./office-layout.ts";

const SEAT_0 = DESKS[0]?.seat ?? DOOR;

function directorWithWall(wallNow: () => number) {
  return createDirector({ now: 0, reducedMotion: false, wallClock: wallNow });
}

describe("createDirector — 쉬기(설계 §3.7)", () => {
  it("리드가 done으로 10분 조용하면 소파 칸으로 걸어가 sofa-rest", () => {
    let wall = 0;
    const director = directorWithWall(() => wall);
    director.setAgents([agent("a", { status: "done", updatedAt: 0 })]);
    director.tick(0);

    wall = 600_000;
    const resting = tickUntil(director, 0, (frames) => {
      const f = frameOf(frames, "a");
      return !isWalking(f) && f.pose === "sofa-rest";
    });
    expect(at(frameOf(resting.frames, "a"))).toEqual(REST_SLOTS[0]?.point);
  });

  it("쉬는 동안 새 행(updatedAt = 벽시계)이 오면 자기 책상으로 돌아온다", () => {
    let wall = 0;
    const director = directorWithWall(() => wall);
    director.setAgents([agent("a", { status: "done", updatedAt: 0 })]);
    director.tick(0);
    wall = 600_000;
    const resting = tickUntil(director, 0, (frames) => {
      const f = frameOf(frames, "a");
      return !isWalking(f) && f.pose === "sofa-rest";
    });

    director.setAgents([agent("a", { activity: "edit", updatedAt: wall })]);
    const back = tickUntil(
      director,
      resting.now,
      (frames) => frameOf(frames, "a").pose === "sit-type",
    );
    expect(at(frameOf(back.frames, "a"))).toEqual(SEAT_0);
  });

  it("쉬는 중 waiting이 오면 다음 tick에 바로 걸으며 알림, 결국 자기 책상", () => {
    let wall = 0;
    const director = directorWithWall(() => wall);
    director.setAgents([agent("a", { status: "done", updatedAt: 0 })]);
    director.tick(0);
    wall = 600_000;
    const resting = tickUntil(director, 0, (frames) => {
      const f = frameOf(frames, "a");
      return !isWalking(f) && f.pose === "sofa-rest";
    });

    director.setAgents([
      agent("a", { status: "waiting", bubble: "승인", updatedAt: wall }),
    ]);
    const nextTick = director.tick(resting.now + 50);
    const frame = frameOf(nextTick, "a");
    expect(isWalking(frame)).toBe(true);
    expect(frame.icon).toBe("alert");
    expect(frame.monitor).toBe("alert");

    const raised = tickUntil(
      director,
      resting.now + 50,
      (frames) => frameOf(frames, "a").pose === "sit-raise-hand",
    );
    expect(at(frameOf(raised.frames, "a"))).toEqual(SEAT_0);
  });

  it("같은 팀 리드 5명이 모두 쉬려 하면 4명만 쉼 칸(카운터 칸은 stand), 다섯째는 자기 책상", () => {
    let wall = 0;
    const director = directorWithWall(() => wall);
    const leads = [1, 2, 3, 4, 5].map((n) =>
      agent(`l${n}`, {
        sessionId: `l${n}`,
        folder: "p",
        status: "done",
        updatedAt: 0,
      }),
    );
    director.setAgents(leads);
    director.tick(0);
    wall = 600_000;

    const settled = tickUntil(director, 0, (frames) => {
      const resting = frames.filter(
        (f) => f.pose === "sofa-rest" || f.pose === "stand",
      );
      return resting.length === 4;
    });

    const restingFrames = leads
      .map((l) => frameOf(settled.frames, l.key))
      .filter((f) => f.pose === "sofa-rest" || f.pose === "stand");
    expect(restingFrames).toHaveLength(4);
    const restingPoints = restingFrames.map(at);
    for (const slot of REST_SLOTS) {
      expect(restingPoints).toContainEqual(slot.point);
    }

    const stayed = leads
      .map((l) => frameOf(settled.frames, l.key))
      .filter((f) => f.pose !== "sofa-rest" && f.pose !== "stand");
    expect(stayed).toHaveLength(1);
    expect(stayed[0]?.pose).toBe("sit-lean-mug");
    expect(stayed[0]?.deskId).not.toBeNull();
  });

  it("쉬던 리드의 팀이 밀려나면 그 쉼 칸이 그 틱에 풀려 다른 리드가 바로 쓴다(Review Focus 5)", () => {
    const wall = 600_000;
    const director = directorWithWall(() => wall);
    const a1 = agent("a1", {
      sessionId: "a1",
      folder: "a",
      status: "done",
      updatedAt: 0,
    });
    const b1 = agent("b1", { sessionId: "b1", folder: "b", updatedAt: 100 });
    const c1 = agent("c1", { sessionId: "c1", folder: "c", updatedAt: 100 });
    const d1 = agent("d1", { sessionId: "d1", folder: "d", updatedAt: 100 });
    director.setAgents([a1, b1, c1, d1]);
    director.tick(0);

    const resting = tickUntil(director, 0, (frames) => {
      const f = frameOf(frames, "a1");
      return !isWalking(f) && f.pose === "sofa-rest";
    });
    expect(at(frameOf(resting.frames, "a1"))).toEqual(REST_SLOTS[0]?.point);

    const e1 = agent("e1", {
      sessionId: "e1",
      folder: "e",
      status: "waiting",
      updatedAt: 5,
    });
    director.setAgents([a1, b1, c1, d1, e1]);
    const evicted = director.tick(resting.now + 10);
    expect(frameOf(evicted, "a1").visible).toBe(false);

    // b가 같은 틀에 쉬려 하면 a1이 놓은 칸(쉼 칸 0)을 바로 쓴다.
    const b1Done = { ...b1, status: "done" as const, updatedAt: 0 };
    director.setAgents([a1, b1Done, c1, d1, e1]);
    const b1Resting = tickUntil(
      director,
      resting.now + 10,
      (frames) => frameOf(frames, "b1").pose === "sofa-rest",
    );
    expect(at(frameOf(b1Resting.frames, "b1"))).toEqual(REST_SLOTS[0]?.point);
  });

  it("벽시계를 안 움직이고 tick(now)만 1시간 넘겨도 쉬지 않는다", () => {
    const director = directorWithWall(() => 0);
    director.setAgents([agent("a", { status: "done", updatedAt: 0 })]);
    director.tick(0);
    const frame = frameOf(director.tick(3_600_000), "a");
    expect(frame.pose).toBe("sit-lean-mug");
    expect(at(frame)).toEqual(SEAT_0);
  });

  it("나가던 key가 숨은 팀으로 돌아오면(rejoin) 걷지 않고 문 앞에서 멈춘다(컨트롤러 결정 결함 수정)", () => {
    const director = directorWithWall(() => 0);
    const a1 = agent("a1", { sessionId: "a1", folder: "a", updatedAt: 1 });
    const others = ["b1", "c1", "d1"].map((f) =>
      agent(f, { sessionId: f, folder: f, updatedAt: 100 }),
    );
    director.setAgents([a1, ...others]);
    director.tick(0); // 4개 구역이 a·b·c·d로 다 찬다.

    // a1이 remove되어 나가는 중(leaving) — 팀 a도 멤버가 없어져 그 구역이 빈다.
    director.setAgents([...others]);
    director.tick(10);

    // 빈 구역(옛 a 자리)을 급한 팀 e가 바로 차지한다(바꾸기가 아니라 "구역이
    // 빔" 규칙) — 이제 돌아올 a는 앉을 구역이 없다.
    const e1 = agent("e1", {
      sessionId: "e1",
      folder: "e",
      status: "waiting",
      updatedAt: 5,
    });
    director.setAgents([...others, e1]);
    director.tick(20);

    // a1이 door에 닿기 전에 같은 key가 다시 온다 — 팀 a는 여전히 숨었다
    // (급함 0이라 바꾸기 대상도 아니다). 고침 전이라면 walkAgain → 목적지
    // null → 바닥 한가운데 showing으로 멈춘다.
    director.setAgents([a1, ...others, e1]);
    const frame = frameOf(director.tick(30), "a1");
    expect(frame.visible).toBe(false);
    expect(at(frame)).toEqual(DOOR);

    // e1이 사라져 구역이 다시 비면, 문 앞에 멈춰 있던 a1이 거기서 걷는다
    // (고침 전이라면 바닥 한가운데서 이미 showing으로 멈춰 있어 안 걷는다).
    director.setAgents([a1, ...others]);
    const moved = tickUntil(
      director,
      30,
      (frames) => !samePoint(at(frameOf(frames, "a1")), DOOR),
    );
    expect(isWalking(frameOf(moved.frames, "a1"))).toBe(true);
  });
});
