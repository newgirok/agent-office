import { describe, expect, it } from "vitest";
import type { Point } from "./office-layout.ts";
import { DESKS, DOOR } from "./office-layout.ts";
import { findPath } from "./path.ts";

function isStraight(a: Point, b: Point): boolean {
  return a.x === b.x || a.y === b.y;
}

describe("findPath — 설계 §3.4", () => {
  it("책상 좌석에서 DOOR까지: 비어 있지 않고 마지막 점이 DOOR", () => {
    const from = DESKS[0]?.seat;
    if (from === undefined) throw new Error("테스트 설정 오류");

    const path = findPath(from, DOOR);

    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual(DOOR);
  });

  it("연속한 두 점(시작점 포함)이 모두 가로 또는 세로 직선이다", () => {
    const from = DESKS[0]?.seat;
    if (from === undefined) throw new Error("테스트 설정 오류");

    const path = findPath(from, DOOR);
    const withStart = [from, ...path];

    for (let i = 1; i < withStart.length; i += 1) {
      const prev = withStart[i - 1];
      const current = withStart[i];
      if (prev === undefined || current === undefined) continue;
      expect(isStraight(prev, current), `${i}번째 구간`).toBe(true);
    }
  });

  it("같은 점이면 [to]만 돌려준다", () => {
    const from = DESKS[0]?.seat;
    if (from === undefined) throw new Error("테스트 설정 오류");

    expect(findPath(from, from)).toEqual([from]);
  });

  it("다른 책상 좌석끼리도 경로를 찾는다", () => {
    const from = DESKS[1]?.seat;
    const to = DESKS[4]?.seat;
    if (from === undefined || to === undefined)
      throw new Error("테스트 설정 오류");

    const path = findPath(from, to);

    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual(to);
  });
});
