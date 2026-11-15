import { describe, expect, it } from "vitest";
import type { ZoneMember } from "./zone-seating.ts";
import { seatZone } from "./zone-seating.ts";

function member(overrides: Partial<ZoneMember> & { key: string }): ZoneMember {
  return {
    lead: false,
    status: "working",
    updatedAt: 0,
    order: 0,
    waitingOrder: Infinity,
    ...overrides,
  };
}

const EMPTY = new Map<string, number>();

describe("seatZone", () => {
  it("리드 둘 + 서브 다섯 — L1 머리, L2와 S1~S4가 멤버, S5 숨김", () => {
    const members = [
      member({ key: "L1", lead: true, order: 0 }),
      member({ key: "L2", lead: true, order: 1 }),
      member({ key: "S1", order: 2 }),
      member({ key: "S2", order: 3 }),
      member({ key: "S3", order: 4 }),
      member({ key: "S4", order: 5 }),
      member({ key: "S5", order: 6 }),
    ];
    const result = seatZone(members, EMPTY);
    expect(result.get("L1")).toBe(0);
    expect(result.get("L2")).toBe(1);
    expect(result.get("S1")).toBe(2);
    expect(result.get("S2")).toBe(3);
    expect(result.get("S3")).toBe(4);
    expect(result.get("S4")).toBe(5);
    expect(result.has("S5")).toBe(false);
  });

  it("서브만 있으면 머리(0)는 비고 1~5에 앉는다", () => {
    const members = [
      member({ key: "S1", order: 0 }),
      member({ key: "S2", order: 1 }),
    ];
    const result = seatZone(members, EMPTY);
    expect([...result.values()].includes(0)).toBe(false);
    expect(result.get("S1")).toBe(1);
    expect(result.get("S2")).toBe(2);
  });

  it("서브가 리드보다 먼저 와도(order가 작아도) 머리는 리드가 차지한다", () => {
    const members = [
      member({ key: "S1", order: 0 }),
      member({ key: "L1", lead: true, order: 1 }),
    ];
    const result = seatZone(members, EMPTY);
    expect(result.get("L1")).toBe(0);
    expect(result.get("S1")).toBe(1);
  });

  it("머리 L1이 빠지면 L2가 0으로 옮기고, 비게 된 1에 S5가 들어간다", () => {
    const prev = new Map([
      ["L2", 1],
      ["S1", 2],
      ["S2", 3],
      ["S3", 4],
      ["S4", 5],
    ]);
    const members = [
      member({ key: "L2", lead: true, order: 1 }),
      member({ key: "S1", order: 2 }),
      member({ key: "S2", order: 3 }),
      member({ key: "S3", order: 4 }),
      member({ key: "S4", order: 5 }),
      member({ key: "S5", order: 6 }),
    ];
    const result = seatZone(members, prev);
    expect(result.get("L2")).toBe(0);
    expect(result.get("S5")).toBe(1);
    expect(result.get("S1")).toBe(2);
    expect(result.get("S4")).toBe(5);
  });

  it("숨은 S5가 waiting이 되면 앉은 멤버 중 가장 오래 조용한 사람과 바뀌고, 머리는 안 바뀐다", () => {
    const prev = new Map([
      ["L1", 0],
      ["L2", 1],
      ["S1", 2],
      ["S2", 3],
      ["S3", 4],
      ["S4", 5],
    ]);
    const members = [
      member({ key: "L1", lead: true, order: 0, updatedAt: 1 }),
      member({ key: "L2", lead: true, order: 1, updatedAt: 50 }),
      member({ key: "S1", order: 2, updatedAt: 40 }),
      member({ key: "S2", order: 3, updatedAt: 10 }),
      member({ key: "S3", order: 4, updatedAt: 30 }),
      member({ key: "S4", order: 5, updatedAt: 20 }),
      member({
        key: "S5",
        order: 6,
        status: "waiting",
        waitingOrder: 0,
      }),
    ];
    const result = seatZone(members, prev);
    expect(result.get("L1")).toBe(0);
    expect(result.get("S5")).toBe(3);
    expect(result.has("S2")).toBe(false);
  });

  it("같은 updatedAt이면 order가 큰(늦게 온) 사람을 내보낸다", () => {
    // 구역이 이미 6자리 다 찼을 때만 숨은 S3가 진짜 넘침이 된다.
    const prev = new Map([
      ["L1", 0],
      ["S1", 1],
      ["S2", 2],
      ["M3", 3],
      ["M4", 4],
      ["M5", 5],
    ]);
    const members = [
      member({ key: "L1", lead: true, order: 0, updatedAt: 1 }),
      member({ key: "S1", order: 1, updatedAt: 10 }),
      member({ key: "S2", order: 2, updatedAt: 10 }),
      member({ key: "M3", order: 3, updatedAt: 100 }),
      member({ key: "M4", order: 4, updatedAt: 100 }),
      member({ key: "M5", order: 5, updatedAt: 100 }),
      member({
        key: "S3",
        order: 6,
        status: "waiting",
        waitingOrder: 0,
      }),
    ];
    const result = seatZone(members, prev);
    expect(result.get("S3")).toBe(2);
    expect(result.has("S2")).toBe(false);
    expect(result.get("S1")).toBe(1);
  });

  it("앉은 멤버가 모두 waiting·failed면 숨은 waiting은 숨김 그대로", () => {
    const prev = new Map([
      ["L1", 0],
      ["S1", 1],
      ["S2", 2],
      ["M3", 3],
      ["M4", 4],
      ["M5", 5],
    ]);
    const members = [
      member({ key: "L1", lead: true, order: 0 }),
      member({ key: "S1", order: 1, status: "waiting", waitingOrder: 5 }),
      member({ key: "S2", order: 2, status: "failed" }),
      member({ key: "M3", order: 3, status: "waiting", waitingOrder: 6 }),
      member({ key: "M4", order: 4, status: "failed" }),
      member({ key: "M5", order: 5, status: "waiting", waitingOrder: 7 }),
      member({
        key: "S3",
        order: 6,
        status: "waiting",
        waitingOrder: 0,
      }),
    ];
    const result = seatZone(members, prev);
    expect(result.has("S3")).toBe(false);
    expect(result.get("S1")).toBe(1);
    expect(result.get("S2")).toBe(2);
  });

  it("상태만 바뀐 같은 목록은 이전 자리를 그대로 유지한다", () => {
    const prev = new Map([
      ["L1", 0],
      ["S1", 1],
      ["S2", 2],
    ]);
    const members = [
      member({ key: "L1", lead: true, order: 0, status: "idle" }),
      member({ key: "S1", order: 1, status: "done" }),
      member({ key: "S2", order: 2, status: "working" }),
    ];
    const result = seatZone(members, prev);
    expect(result.get("L1")).toBe(0);
    expect(result.get("S1")).toBe(1);
    expect(result.get("S2")).toBe(2);
  });
});
