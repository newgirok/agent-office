import { describe, expect, it } from "vitest";
import type { Director } from "./director.ts";
import { createDirector } from "./director.ts";
import {
  agent,
  at,
  frameOf,
  isWalking,
  manhattan,
  tickUntil,
} from "./director-test-kit.ts";
import { DESKS, DOOR, ZONE_SLOTS } from "./office-layout.ts";

const SEAT_0 = DESKS[0]?.seat ?? DOOR;
const SEAT_1 = DESKS[1]?.seat ?? DOOR;
const LIBRARY_0 = ZONE_SLOTS.library[0] ?? DOOR;

// 쉬기(설계 §3.7)는 실제 시계(wallClock)를 보는데, 이 파일의 행은 작은
// updatedAt(기본 0)이라 얼어붙은 가짜 시계로 10분 경계를 건너지 않게 한다 —
// 쉬기 자체는 rest.test.ts·director-rest.test.ts에서 다룬다.
function seated(reducedMotion = false): Director {
  const director = createDirector({
    now: 0,
    reducedMotion,
    wallClock: () => 0,
  });
  director.setAgents([agent("a", { activity: "edit" })]);
  director.tick(0);
  return director;
}

/** 책상 0에서 1000ms 앉아 있다가 `search`를 받아 자료실에 도착한 시각. */
function arriveAtLibrary(director: Director): number {
  director.tick(1000);
  director.setAgents([agent("a", { activity: "search" })]);
  return tickUntil(
    director,
    1000,
    (frames) => frameOf(frames, "a").pose === "stand-shelf",
  ).now;
}

describe("createDirector — 자리·등장", () => {
  it("첫 setAgents의 key는 자기 책상 좌석에 바로 앉는다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([agent("a", { activity: "edit" })]);
    const frame = frameOf(director.tick(0), "a");
    expect(at(frame)).toEqual(SEAT_0);
    expect(frame.pose).toBe("sit-type");
    expect(frame.deskId).toBe(0);
    expect(frame.monitor).toBe("text");
    expect(frame.visible).toBe(true);
  });

  it("그 뒤 새 key는 문에서 걸어 들어와 좌석에 앉는다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([]);
    director.tick(0);
    director.setAgents([agent("b", { activity: "edit" })]);

    const first = frameOf(director.tick(50), "b");
    expect(at(first)).toEqual(DOOR);
    expect(isWalking(first)).toBe(true);
    expect(first.deskId).toBe(0);
    expect(first.monitor).toBe("text");

    const arrived = tickUntil(
      director,
      50,
      (frames) => frameOf(frames, "b").pose === "sit-type",
    );
    expect(arrived.now).toBeGreaterThan(100);
    expect(at(frameOf(arrived.frames, "b"))).toEqual(SEAT_0);
  });
});

describe("createDirector — 최소 표시 시간·기다림", () => {
  it("도착 뒤 600ms 동안 모습을 유지하고, 그 사이 온 상태는 그 뒤에 보인다", () => {
    const director = seated();
    director.tick(100);
    director.setAgents([agent("a", { activity: "read" })]);
    expect(frameOf(director.tick(300), "a").pose).toBe("sit-type");
    expect(frameOf(director.tick(599), "a").pose).toBe("sit-type");
    expect(frameOf(director.tick(600), "a").pose).toBe("sit-read");
  });

  it("그 사이 여러 상태가 오면 마지막 하나만 보인다", () => {
    const director = seated();
    director.setAgents([agent("a", { activity: "read" })]);
    director.setAgents([agent("a", { activity: "think" })]);
    director.setAgents([agent("a", { activity: "execute" })]);
    expect(frameOf(director.tick(600), "a").pose).toBe("sit-watch");
  });

  it("waiting은 최소 표시 시간을 무시하고 바로 다음 tick에 손을 든다", () => {
    const director = seated();
    director.tick(100);
    director.setAgents([
      agent("a", { status: "waiting", bubble: "승인 기다림" }),
    ]);
    const frame = frameOf(director.tick(150), "a");
    expect(frame.pose).toBe("sit-raise-hand");
    expect(frame.icon).toBe("alert");
    expect(frame.bubble).toBe("승인 기다림");
    expect(frame.status).toBe("waiting");
  });
});

describe("createDirector — 같은 틱의 waiting → done", () => {
  it("책상에서 waiting 다음 done이 오면 손 들기를 600ms 보인 뒤 기대앉는다", () => {
    const director = seated();
    director.tick(1000);
    director.setAgents([agent("a", { status: "waiting" })]);
    director.setAgents([agent("a", { status: "done" })]);
    expect(frameOf(director.tick(1050), "a").pose).toBe("sit-raise-hand");
    expect(frameOf(director.tick(1649), "a").pose).toBe("sit-raise-hand");
    expect(frameOf(director.tick(1650), "a").pose).toBe("sit-lean-mug");
  });
});

describe("createDirector — 걷기", () => {
  it("자료실로 걷는 중 edit이 오면 자료실을 거치지 않고 책상으로 방향을 바꾼다", () => {
    const director = seated();
    director.tick(1000);
    director.setAgents([agent("a", { activity: "search" })]);
    let frame = frameOf(director.tick(1050), "a");
    expect(isWalking(frame)).toBe(true);
    expect(frame.icon).toBe("magnifier");
    for (let now = 1100; now <= 2200; now += 50) director.tick(now);

    frame = frameOf(director.tick(2250), "a");
    expect(isWalking(frame)).toBe(true);
    const turnedAt = at(frame);
    director.setAgents([agent("a", { activity: "edit" })]);

    let previous = manhattan(turnedAt, SEAT_0);
    for (let now = 2300; now <= 4500; now += 50) {
      frame = frameOf(director.tick(now), "a");
      expect(frame.x).toBeGreaterThanOrEqual(turnedAt.x);
      expect(frame.pose).not.toBe("stand-shelf");
      const distance = manhattan(at(frame), SEAT_0);
      expect(distance).toBeLessThanOrEqual(previous);
      previous = distance;
    }
    expect(at(frame)).toEqual(SEAT_0);
    expect(frame.pose).toBe("sit-type");
  });

  it("자료실 도착 직후 edit이 오면 600ms 책장을 보고 책상으로 걸어간다", () => {
    const director = seated();
    const arrivedAt = arriveAtLibrary(director);
    director.setAgents([agent("a", { activity: "edit" })]);

    let frame = frameOf(director.tick(arrivedAt + 50), "a");
    expect(frame.pose).toBe("stand-shelf");
    expect(at(frame)).toEqual(LIBRARY_0);
    expect(frame.deskId).toBe(0);
    expect(frame.monitor).toBe("on");
    expect(frameOf(director.tick(arrivedAt + 599), "a").pose).toBe(
      "stand-shelf",
    );
    frame = frameOf(director.tick(arrivedAt + 600), "a");
    expect(isWalking(frame)).toBe(true);

    const seatedAt = tickUntil(
      director,
      arrivedAt + 600,
      (frames) => frameOf(frames, "a").pose === "sit-type",
    );
    expect(at(frameOf(seatedAt.frames, "a"))).toEqual(SEAT_0);
  });

  it("자료실에 서 있는데 waiting이 오면 바로 아이콘을 띄우고 책상으로 가 손을 든다", () => {
    const director = seated();
    const arrivedAt = arriveAtLibrary(director);
    director.tick(arrivedAt + 100);
    director.setAgents([agent("a", { status: "waiting", bubble: "질문" })]);

    const frame = frameOf(director.tick(arrivedAt + 150), "a");
    expect(frame.icon).toBe("alert");
    expect(frame.bubble).toBe("질문");
    expect(isWalking(frame)).toBe(true);
    expect(frame.monitor).toBe("alert");

    const raised = tickUntil(
      director,
      arrivedAt + 150,
      (frames) => frameOf(frames, "a").pose === "sit-raise-hand",
    );
    expect(at(frameOf(raised.frames, "a"))).toEqual(SEAT_0);
  });
});

describe("createDirector — 프레임·라벨·움직임 줄이기", () => {
  it("프레임 번호는 83ms마다 0↔1, 프레임이 하나인 자세는 늘 0", () => {
    const director = seated();
    expect(frameOf(director.tick(82), "a").frame).toBe(0);
    expect(frameOf(director.tick(83), "a").frame).toBe(1);
    expect(frameOf(director.tick(166), "a").frame).toBe(0);
    director.setAgents([agent("a", { activity: "read" })]);
    expect(frameOf(director.tick(600), "a").pose).toBe("sit-read");
    expect(frameOf(director.tick(683), "a").frame).toBe(0);
  });

  it("이름표: 메인은 리드, 서브는 역할, 모르면 '서브에이전트'(roleIcon·lead·updatedAt도 행 값)", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("m", { updatedAt: 10 }),
      agent("m:r", { agentId: "r", agentType: "reviewer", updatedAt: 20 }),
      agent("m:x", { agentId: "x", agentType: null, updatedAt: 30 }),
    ]);
    const frames = director.tick(0);
    const m = frameOf(frames, "m");
    expect(m.label).toBe("리드");
    expect(m.roleIcon).toBe("crown");
    expect(m.lead).toBe(true);
    expect(m.updatedAt).toBe(10);
    const r = frameOf(frames, "m:r");
    expect(r.label).toBe("리뷰");
    expect(r.roleIcon).toBe("glasses");
    expect(r.lead).toBe(false);
    expect(frameOf(frames, "m:x").label).toBe("서브에이전트");
  });

  it("reducedMotion이면 걷지 않고 바로 자리를 바꾸고 프레임은 늘 0", () => {
    const director = seated(true);
    expect(director.reducedMotion).toBe(true);
    for (let now = 0; now <= 1000; now += 41) {
      expect(frameOf(director.tick(now), "a").frame).toBe(0);
    }
    director.setAgents([agent("a", { activity: "search" })]);
    const frame = frameOf(director.tick(1050), "a");
    expect(at(frame)).toEqual(LIBRARY_0);
    expect(frame.pose).toBe("stand-shelf");

    director.setAgents([agent("a", { activity: "search" }), agent("b")]);
    expect(at(frameOf(director.tick(1100), "b"))).toEqual(SEAT_1);
  });

  it("모르는 값·시계가 와도 던지지 않는다", () => {
    const director = seated();
    const odd = { ...agent("a"), status: "??", activity: "??" };
    expect(() => {
      director.setAgents([odd as unknown as ReturnType<typeof agent>]);
      director.tick(Number.NaN);
      director.tick(-5);
      director.tick(700);
    }).not.toThrow();
  });
});
