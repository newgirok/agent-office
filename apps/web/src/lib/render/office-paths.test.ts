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

/** 가로·세로 선분까지 거리. */
function distanceToSegment(p: Point, a: Point, b: Point): number {
  const x = Math.min(Math.max(p.x, Math.min(a.x, b.x)), Math.max(a.x, b.x));
  const y = Math.min(Math.max(p.y, Math.min(a.y, b.y)), Math.max(a.y, b.y));
  return Math.hypot(p.x - x, p.y - y);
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

describe("findPath — 문에서 모든 책상까지(설계 §3.6)", () => {
  it.each(DESKS.map((desk) => [desk.id, desk.seat] as const))(
    "DOOR에서 DESKS[%i].seat까지 길이 닿는다",
    (_id, seat) => {
      const path = findPath(DOOR, seat);
      expect(path.length).toBeGreaterThan(0);
      expect(path[path.length - 1]).toEqual(seat);
    },
  );

  it("자리는 막다른 끝(간선 하나) — 걷는 사람이 남의 의자를 지나가지 않는다", () => {
    for (const desk of DESKS) {
      const index = WAYPOINTS.nodes.findIndex((node) => same(node, desk.seat));
      const degree = WAYPOINTS.edges.filter(
        ([a, b]) => a === index || b === index,
      ).length;
      expect(degree, `desk ${desk.id}`).toBe(1);
    }
  });

  it("남의 간선은 자리에서 몸 반폭(6) 넘게 떨어져 지나간다", () => {
    for (const desk of DESKS) {
      const index = WAYPOINTS.nodes.findIndex((node) => same(node, desk.seat));
      for (const [a, b] of WAYPOINTS.edges) {
        if (a === index || b === index) continue;
        const from = WAYPOINTS.nodes[a];
        const to = WAYPOINTS.nodes[b];
        if (from === undefined || to === undefined) continue;
        const gap = distanceToSegment(desk.seat, from, to);
        expect(gap, `desk ${desk.id} ↔ ${a}-${b}`).toBeGreaterThan(6);
      }
    }
  });
});
