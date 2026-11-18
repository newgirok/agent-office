import { describe, expect, it } from "vitest";
import {
  DESKS,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
  SEATS_PER_ZONE,
  SIGN_SIZE,
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  TILE,
  ZONE_SIGNS,
  ZONE_SLOTS,
} from "./office-layout.ts";

describe("office-layout 값 — 설계 §3.4", () => {
  it("논리 크기는 480×288, 타일 16", () => {
    expect([OFFICE_WIDTH, OFFICE_HEIGHT, TILE]).toEqual([480, 288, 16]);
  });

  it("책상 24개 — 구역 4 × 6자리", () => {
    expect(DESKS).toHaveLength(24);
  });

  it("자리(발 기준점) 좌표 — 쐐기형 섬(설계 §3.6): 리드 + 가까운 열 2 + 먼 열 3", () => {
    expect(DESKS.slice(0, 6).map((desk) => desk.seat)).toEqual([
      { x: 88, y: 115 },
      { x: 134, y: 101 },
      { x: 134, y: 129 },
      { x: 180, y: 115 },
      { x: 180, y: 87 },
      { x: 180, y: 143 },
    ]);
    expect(DESKS[6]?.seat).toEqual({ x: 228, y: 115 });
    expect(DESKS[12]?.seat).toEqual({ x: 88, y: 219 });
    expect(DESKS[23]?.seat).toEqual({ x: 320, y: 247 });
  });

  it("모니터(옛 2D 그림 자리)는 자리 + (−18, −12)", () => {
    for (const desk of DESKS) {
      expect(desk.monitor).toEqual({
        x: desk.seat.x - 18,
        y: desk.seat.y - 12,
      });
    }
  });

  it("머리 자리는 구역마다 하나, id = [0, 6, 12, 18]", () => {
    expect(DESKS.filter((desk) => desk.head).map((desk) => desk.id)).toEqual([
      0, 6, 12, 18,
    ]);
  });

  it("id = 구역 × 6 + 구역 안 순서(0 = 머리), 구역마다 6자리", () => {
    DESKS.forEach((desk, i) => {
      expect(desk.id).toBe(i);
      expect(desk.zone).toBe(Math.floor(i / SEATS_PER_ZONE));
      expect(desk.head).toBe(i % SEATS_PER_ZONE === 0);
    });
  });

  describe.each([0, 1, 2, 3])("구역 %i — 리드는 팀 머리(설계 §3.6)", (zone) => {
    const seats = DESKS.filter((desk) => desk.zone === zone);
    const head = seats.find((desk) => desk.head);
    const members = seats.filter((desk) => !desk.head);

    it("머리 자리 x가 가장 서쪽, y는 구역 자리 y 최소·최대의 가운데 ±2", () => {
      expect(head).toBeDefined();
      if (head === undefined) return;
      for (const member of members) {
        expect(head.seat.x, `desk ${member.id}`).toBeLessThan(member.seat.x);
      }
      const ys = seats.map((desk) => desk.seat.y);
      const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
      expect(Math.abs(head.seat.y - middle)).toBeLessThanOrEqual(2);
    });

    it("멤버 5 = 가까운 열 2(x 같음) + 그 동쪽 열 3(x 같음), 열 안 y 간격이 같다", () => {
      const columns = [...new Set(members.map((d) => d.seat.x))].sort(
        (a, b) => a - b,
      );
      expect(columns).toHaveLength(2);
      const [near, far] = columns.map((x) =>
        members
          .filter((d) => d.seat.x === x)
          .map((d) => d.seat.y)
          .sort((a, b) => a - b),
      );
      expect(near).toHaveLength(2);
      expect(far).toHaveLength(3);
      if (near === undefined || far === undefined || head === undefined) return;
      // 가까운 열 2자리는 리드 줄을 사이에 두고 위·아래.
      expect(near[0]).toBeLessThan(head.seat.y);
      expect(near[1]).toBeGreaterThan(head.seat.y);
      const gaps = [near, far].flatMap((ys) =>
        ys.slice(1).map((y, i) => y - (ys[i] ?? y)),
      );
      for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0] ?? 0);
    });
  });

  it("명판(앞 칸막이 가운데)·팀 넘침 좌표와 크기", () => {
    expect(ZONE_SIGNS[3]).toEqual({ x: 279.5, y: 264 });
    expect(SIGN_SIZE).toEqual({ width: 84, height: 12.5 });
    expect(TEAM_OVERFLOW).toEqual({ x: 301, y: 10 });
    expect(TEAM_OVERFLOW_SIZE).toEqual({ width: 28, height: 14 });
  });

  it("쉼 칸 4개 — 소파 둘 + 카운터 둘", () => {
    expect(REST_SLOTS.map((slot) => slot.seat)).toEqual([
      "sofa",
      "sofa",
      "counter",
      "counter",
    ]);
  });

  it("창가 칸은 4개(그 밖 활동 구역 칸은 3개, 회의실은 4개)", () => {
    expect(ZONE_SLOTS.window).toHaveLength(4);
    expect(ZONE_SLOTS.library).toHaveLength(3);
    expect(ZONE_SLOTS.shredder).toHaveLength(3);
    expect(ZONE_SLOTS.mailbox).toHaveLength(3);
    expect(ZONE_SLOTS.meeting).toHaveLength(4);
  });
});
