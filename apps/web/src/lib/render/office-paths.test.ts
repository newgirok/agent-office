import { describe, expect, it } from "vitest";
import type { Point } from "./office-layout.ts";
import { DESKS, DOOR, REST_SLOTS, ZONE_SLOTS } from "./office-layout.ts";
import { WAYPOINTS } from "./office-paths.ts";
import { findPath } from "./path.ts";

const zonePoints: readonly Point[] = Object.values(ZONE_SLOTS).flat();
const standPoints: readonly Point[] = [
  ...DESKS.map((desk) => desk.seat),
  ...zonePoints,
  ...REST_SLOTS.map((slot) => slot.point),
  DOOR,
];

function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

describe("WAYPOINTS — 설계 §3.4 걷기 길 그래프", () => {
  it("좌석·구역 칸·쉼 칸·문이 모두 길 노드다", () => {
    for (const point of standPoints) {
      const found = WAYPOINTS.nodes.some((node) => same(node, point));
      expect(found, `${point.x},${point.y}`).toBe(true);
    }
  });

  it("간선은 있는 노드를 잇고 모두 가로 또는 세로 직선이다", () => {
    const count = WAYPOINTS.nodes.length;
    for (const [a, b] of WAYPOINTS.edges) {
      expect(a).toBeLessThan(count);
      expect(b).toBeLessThan(count);
      const from = WAYPOINTS.nodes[a];
      const to = WAYPOINTS.nodes[b];
      if (from === undefined || to === undefined) continue;
      expect(from.x === to.x || from.y === to.y, `${a}-${b}`).toBe(true);
    }
  });

  it("모든 노드가 0번 노드에서 닿는 연결 그래프다", () => {
    const neighbors = new Map<number, number[]>();
    for (const [a, b] of WAYPOINTS.edges) {
      neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
      neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
    }
    const seen = new Set<number>([0]);
    const queue = [0];
    while (queue.length > 0) {
      const current = queue.shift() ?? 0;
      for (const next of neighbors.get(current) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(WAYPOINTS.nodes.length);
  });
});

describe("findPath — 문에서 먼 책상까지", () => {
  it("DOOR에서 DESKS[18].seat까지 빈 배열이 아니다", () => {
    const seat = DESKS[18]?.seat;
    expect(seat).toBeDefined();
    if (seat === undefined) return;
    expect(findPath(DOOR, seat).length).toBeGreaterThan(0);
  });
});
