import { describe, expect, it } from "vitest";
import {
  DESKS,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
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

  it("자리(발 기준점) 좌표 — 설계 §3.4 좌표 표", () => {
    expect(DESKS[0]?.seat).toEqual({ x: 104, y: 91 });
    expect(DESKS[5]?.seat).toEqual({ x: 184, y: 143 });
    expect(DESKS[6]?.seat).toEqual({ x: 244, y: 91 });
    expect(DESKS[12]?.seat).toEqual({ x: 104, y: 195 });
    expect(DESKS[23]?.seat).toEqual({ x: 324, y: 247 });
  });

  it("모니터(책상 + (2, −5))", () => {
    expect(DESKS[0]?.monitor).toEqual({ x: 86, y: 79 });
  });

  it("머리 자리(r0·c0)는 구역마다 하나, id = [0, 6, 12, 18]", () => {
    expect(DESKS.filter((desk) => desk.head).map((desk) => desk.id)).toEqual([
      0, 6, 12, 18,
    ]);
  });

  it("팻말·팀 넘침 좌표와 크기", () => {
    expect(ZONE_SIGNS[3]).toEqual({ x: 239.5, y: 259 });
    expect(SIGN_SIZE).toEqual({ width: 96, height: 10 });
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
