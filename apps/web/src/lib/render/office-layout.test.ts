import { describe, expect, it } from "vitest";
import { OFFICE_SPRITES } from "./sprites/office-sprites.ts";
import type { Point } from "./office-layout.ts";
import {
  DESKS,
  DOOR,
  LOUNGE_SLOTS,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  PLACEMENTS,
  TILE,
  WAYPOINTS,
  ZONE_SLOTS,
} from "./office-layout.ts";

const FLOOR_TOP = 2 * TILE;

const zonePoints: readonly Point[] = Object.values(ZONE_SLOTS).flat();
const standPoints: readonly Point[] = [
  ...DESKS.map((desk) => desk.seat),
  ...zonePoints,
  ...LOUNGE_SLOTS,
];

function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

describe("office-layout 값", () => {
  it("논리 크기는 320×192, 타일 16", () => {
    expect([OFFICE_WIDTH, OFFICE_HEIGHT, TILE]).toEqual([320, 192, 16]);
  });

  it("책상 6개, id는 0~5", () => {
    expect(DESKS).toHaveLength(6);
    expect(DESKS.map((desk) => desk.id)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("구역 칸은 3개씩(회의실 4), 휴게 칸 4개", () => {
    expect(ZONE_SLOTS.library).toHaveLength(3);
    expect(ZONE_SLOTS.window).toHaveLength(3);
    expect(ZONE_SLOTS.shredder).toHaveLength(3);
    expect(ZONE_SLOTS.mailbox).toHaveLength(3);
    expect(ZONE_SLOTS.meeting).toHaveLength(4);
    expect(LOUNGE_SLOTS).toHaveLength(4);
  });
});

describe("PLACEMENTS", () => {
  it("모든 그림 이름이 OFFICE_SPRITES에 있고 사무실 안에 들어간다", () => {
    for (const placement of PLACEMENTS) {
      const def = OFFICE_SPRITES[placement.sprite];
      expect(def, placement.sprite).toBeDefined();
      if (def === undefined) continue;
      expect(placement.x).toBeGreaterThanOrEqual(0);
      expect(placement.y).toBeGreaterThanOrEqual(0);
      expect(placement.x + def.width).toBeLessThanOrEqual(OFFICE_WIDTH);
      expect(placement.y + def.height).toBeLessThanOrEqual(OFFICE_HEIGHT);
    }
  });
});

describe("서는 자리", () => {
  it("좌석·구역 칸·휴게 칸·문이 모두 바닥 영역 안에 있다", () => {
    for (const point of [...standPoints, DOOR]) {
      expect(point.y).toBeGreaterThanOrEqual(FLOOR_TOP);
      expect(point.y).toBeLessThan(OFFICE_HEIGHT);
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThan(OFFICE_WIDTH);
    }
  });

  it("좌석·칸이 길 노드와 같거나 한 노드에서 가로·세로 직선으로 이어진다", () => {
    for (const point of standPoints) {
      const reachable = WAYPOINTS.nodes.some(
        (node) => same(node, point) || node.x === point.x || node.y === point.y,
      );
      expect(reachable, `${point.x},${point.y}`).toBe(true);
    }
  });
});

describe("WAYPOINTS", () => {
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
