import { describe, expect, it } from "vitest";
import { MAX_TICK_MS, WALK_TILES_PER_SEC, createDirector } from "./director.ts";
import {
  agent,
  at,
  frameOf,
  isWalking,
  manhattan,
  tickUntil,
} from "./director-test-kit.ts";
import { DESKS, DOOR, REST_SLOTS, TILE, ZONE_SLOTS } from "./office-layout.ts";

const SEAT_0 = DESKS[0]?.seat ?? DOOR;
const SEAT_1 = DESKS[1]?.seat ?? DOOR;
const MEETING = ZONE_SLOTS.meeting;

describe("createDirector — 퇴장", () => {
  it("걷는 중 remove되면 문으로 가 사라지고, 그 사이 그 책상에 새 key가 앉는다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([agent("a")]);
    director.tick(0);
    director.tick(1000);
    director.setAgents([agent("a", { activity: "search" })]);
    expect(isWalking(frameOf(director.tick(1100), "a"))).toBe(true);

    director.setAgents([]);
    const leaving = frameOf(director.tick(1150), "a");
    expect(isWalking(leaving)).toBe(true);
    expect(leaving.deskId).toBeNull();

    director.setAgents([agent("b")]);
    const entering = frameOf(director.tick(1200), "b");
    expect(entering.deskId).toBe(0);

    let lastA = at(leaving);
    const gone = tickUntil(director, 1200, (frames) => {
      const a = frames.find((frame) => frame.key === "a");
      if (a !== undefined) lastA = at(a);
      return a === undefined;
    });
    expect(manhattan(lastA, DOOR)).toBeLessThanOrEqual(TILE);

    const sat = tickUntil(
      director,
      gone.now,
      (frames) => frameOf(frames, "b").pose === "sit-type",
    );
    expect(at(frameOf(sat.frames, "b"))).toEqual(SEAT_0);
  });

  it("remove 직후 같은 key가 다시 오면 퇴장을 취소하고 원래 책상으로 간다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([agent("a")]);
    director.tick(0);
    director.setAgents([]);
    director.tick(200);
    director.setAgents([agent("a")]);

    const frames = director.tick(250);
    expect(frames).toHaveLength(1);
    expect(frameOf(frames, "a").deskId).toBe(0);
    const back = tickUntil(
      director,
      250,
      (all) => frameOf(all, "a").pose === "sit-type",
    );
    expect(back.frames).toHaveLength(1);
    expect(at(frameOf(back.frames, "a"))).toEqual(SEAT_0);
  });
});

describe("createDirector — 휴게 공간", () => {
  // DESKS.length(24)개 책상이 다 차야 휴게로 넘친다 — Task 5가 team-seating으로
  // 바꾸기 전까지의 임시 자리 배정(개인 단위) 기준.
  const keys = Array.from({ length: DESKS.length + 1 }, (_, i) => `k${i}`);

  it("25번째는 휴게 칸에 stand로 서고, 책상이 비면 그 책상으로 걸어가 앉는다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents(keys.map((key) => agent(key)));
    const last = keys[keys.length - 1] ?? "";
    const overflow = frameOf(director.tick(0), last);
    expect(at(overflow)).toEqual(REST_SLOTS[0]?.point);
    expect(overflow.pose).toBe("stand");
    expect(overflow.deskId).toBeNull();
    expect(overflow.monitor).toBeNull();

    director.setAgents(keys.slice(1).map((key) => agent(key)));
    const sat = tickUntil(
      director,
      0,
      (frames) => frameOf(frames, last).pose === "sit-type",
    );
    const frame = frameOf(sat.frames, last);
    expect(at(frame)).toEqual(SEAT_0);
    expect(frame.deskId).toBe(0);
  });

  it("휴게 칸에서도 waiting 아이콘·말풍선은 그대로, 책상+쉼 칸을 넘으면 안 보인다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    const overflowKeys = Array.from(
      { length: REST_SLOTS.length - 1 },
      (_, i) => `k${DESKS.length + 1 + i}`,
    );
    const hiddenKey = `k${DESKS.length + REST_SLOTS.length}`;
    const many = [...keys, ...overflowKeys, hiddenKey];
    const firstLounge = keys[keys.length - 1] ?? "";
    const lastLounge = overflowKeys[overflowKeys.length - 1] ?? "";
    director.setAgents(
      many.map((key) =>
        key === firstLounge
          ? agent(key, { status: "waiting", bubble: "승인?" })
          : agent(key),
      ),
    );
    const frames = director.tick(0);
    const waiting = frameOf(frames, firstLounge);
    expect(waiting.pose).toBe("stand");
    expect(waiting.icon).toBe("alert");
    expect(waiting.bubble).toBe("승인?");
    expect(frameOf(frames, lastLounge).visible).toBe(true);
    expect(frameOf(frames, hiddenKey).visible).toBe(false);
  });
});

describe("createDirector — 긴 틱", () => {
  it("한 틱에 MAX_TICK_MS 넘게 걷지 않지만, 대기 중이던 모습은 적용된다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([agent("a")]);
    director.tick(0);
    director.setAgents([agent("a", { activity: "read" })]);
    expect(frameOf(director.tick(600_000), "a").pose).toBe("sit-read");

    director.setAgents([agent("a", { activity: "search" })]);
    const frame = frameOf(director.tick(1_200_000), "a");
    expect(frame.icon).toBe("magnifier");
    expect(isWalking(frame)).toBe(true);
    const moved = manhattan(at(frame), SEAT_0);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(
      (MAX_TICK_MS / 1000) * WALK_TILES_PER_SEC * TILE,
    );
  });
});

describe("createDirector — 안내 장면", () => {
  function withDelegatingMain(
    activity: "delegate" | "think",
    status: "working" | "waiting" = "working",
  ) {
    const director = createDirector({ now: 0, reducedMotion: false });
    const main = agent("s", { activity });
    director.setAgents([main]);
    director.tick(0);
    director.setAgents([
      main,
      agent("s:x", {
        sessionId: "s",
        agentId: "x",
        agentType: "reviewer",
        activity: "read",
        status,
      }),
    ]);
    return director;
  }

  it("메인이 delegate면 서브는 회의실 메인 옆 칸에 600ms 서 있다가 책상으로 간다", () => {
    const director = withDelegatingMain("delegate");
    const main = frameOf(director.tick(0), "s");
    expect(at(main)).toEqual(MEETING[0]);
    expect(main.pose).toBe("stand-gesture");

    const guided = tickUntil(director, 0, (frames) => {
      const sub = frameOf(frames, "s:x");
      return !isWalking(sub) && sub.x === MEETING[1]?.x;
    });
    const sub = frameOf(guided.frames, "s:x");
    expect(at(sub)).toEqual(MEETING[1]);
    expect(sub.pose).toBe("stand");
    expect(frameOf(director.tick(guided.now + 599), "s:x").pose).toBe("stand");
    expect(isWalking(frameOf(director.tick(guided.now + 600), "s:x"))).toBe(
      true,
    );

    const sat = tickUntil(
      director,
      guided.now + 600,
      (frames) => frameOf(frames, "s:x").pose === "sit-read",
    );
    expect(at(frameOf(sat.frames, "s:x"))).toEqual(SEAT_1);
    expect(frameOf(sat.frames, "s").pose).toBe("stand-gesture");
  });

  it("메인이 delegate가 아니면 서브는 곧장 책상으로 간다", () => {
    const director = withDelegatingMain("think");
    const sat = tickUntil(director, 0, (frames) => {
      const sub = frameOf(frames, "s:x");
      expect(sub.x).toBeLessThan(MEETING[0]?.x ?? 0);
      expect(sub.pose).not.toBe("stand");
      return sub.pose === "sit-read";
    });
    expect(at(frameOf(sat.frames, "s:x"))).toEqual(SEAT_1);
  });

  it("새 서브의 첫 상태가 waiting이면 회의실에 들르지 않고 책상으로 간다", () => {
    const director = withDelegatingMain("delegate", "waiting");
    const raised = tickUntil(director, 0, (frames) => {
      const sub = frameOf(frames, "s:x");
      expect(sub.x).toBeLessThan(MEETING[0]?.x ?? 0);
      return sub.pose === "sit-raise-hand";
    });
    expect(at(frameOf(raised.frames, "s:x"))).toEqual(SEAT_1);
  });
});
