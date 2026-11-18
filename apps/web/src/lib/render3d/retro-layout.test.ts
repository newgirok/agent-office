/**
 * 90년대 사무실 배치(8단계 설계 §3, 9단계 앞 칸막이) — 칸막이·소품 자리를 three 없이 본다. 기존
 * 막기·겹침 검사(`office-props.test.ts`)는 새 발자국까지 PROPS로 그대로 본다. 여기서는 칸막이 둘레·틈,
 * 가로 복도 여유, 그리고 막히지 않은 길로 문에서 모든 칸에 닿는지(Review Focus 3)를 본다.
 */

import { describe, expect, it } from "vitest";
import {
  DESKS,
  DOOR,
  REST_SLOTS,
  ZONE_ORIGINS,
  ZONE_SIGNS,
  ZONE_SLOTS,
  type Point,
} from "../render/office-layout.ts";
import { WAYPOINTS } from "../render/office-paths.ts";
import {
  FRONT_PARTITIONS,
  PARTITION_GAPS,
  PARTITION_SEGMENTS,
} from "./partition-layout.ts";
import { crosses, rectOf } from "./prop-rect-kit.ts";
import { deskSet, PROPS } from "./office-props.ts";

const BODY_HALF_WIDTH = 6;
const CORRIDORS = [66, 170] as const; // 가로 복도 y(`office-paths.ts`)

function edges(): [Point, Point][] {
  return WAYPOINTS.edges.flatMap(([a, b]) => {
    const p = WAYPOINTS.nodes[a];
    const q = WAYPOINTS.nodes[b];
    return p === undefined || q === undefined ? [] : [[p, q]];
  });
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

describe("PARTITION_SEGMENTS — 팀 구역 둘레 낮은 칸막이", () => {
  it("구역마다 북·서 둘레에 칸막이가 있고 PROPS에 같은 발자국으로 들어 있다", () => {
    ZONE_ORIGINS.forEach((origin, zone) => {
      const mine = PARTITION_SEGMENTS.filter((s) => s.zone === zone);
      const north = mine.filter(
        (s) => s.facing === "south" && !FRONT_PARTITIONS.includes(s),
      );
      const west = mine.filter((s) => s.facing === "east");
      expect(north.length, `zone ${zone} north`).toBeGreaterThanOrEqual(2);
      expect(west.length, `zone ${zone} west`).toBeGreaterThanOrEqual(2);
      for (const s of north) expect(s.at.y).toBeLessThan(origin.y);
      for (const s of west) expect(s.at.x).toBeLessThan(origin.x);
    });
    const props = PROPS.filter((p) => p.model === "partition");
    expect(props).toHaveLength(PARTITION_SEGMENTS.length);
    for (const s of PARTITION_SEGMENTS) {
      const same = props.some(
        (p) =>
          p.at.x === s.at.x &&
          p.at.y === s.at.y &&
          p.blocks &&
          Math.abs(p.footprint.width - s.footprint.width) < 1e-9 &&
          Math.abs(p.footprint.depth - s.footprint.depth) < 1e-9,
      );
      expect(same, JSON.stringify(s)).toBe(true);
    }
  });

  it("구역마다 앞(카메라 쪽) 칸막이 하나 — 명판 자리(ZONE_SIGNS), 길이 96, 구역 책상보다 남쪽, 칸막이 목록에 든다", () => {
    expect(FRONT_PARTITIONS).toHaveLength(ZONE_ORIGINS.length);
    FRONT_PARTITIONS.forEach((front, zone) => {
      expect(front.zone).toBe(zone);
      expect(front.facing).toBe("south");
      expect(front.at).toEqual(ZONE_SIGNS[zone]);
      expect(front.length).toBe(96);
      expect(PARTITION_SEGMENTS).toContain(front);
      const south = Math.max(
        ...DESKS.filter((d) => d.zone === zone)
          .flatMap((d) => deskSet(d))
          .filter((p) => p.blocks)
          .map((p) => rectOf(p.at, p.footprint).z1),
      );
      expect(rectOf(front.at, front.footprint).z0).toBeGreaterThan(south);
    });
  });

  it("틈(출입구)마다 길 간선이 지나가고, 리드·멤버 자리 길이 모두 틈으로 들어간다", () => {
    expect(PARTITION_GAPS.length).toBeGreaterThanOrEqual(
      ZONE_ORIGINS.length * 2,
    );
    for (const gap of PARTITION_GAPS) {
      const met = edges().some(([a, b]) =>
        segmentsCross(a, b, gap.from, gap.to),
      );
      expect(met, JSON.stringify(gap)).toBe(true);
      // 틈 폭이 몸 폭(반폭 × 2)보다 넓다.
      const width = Math.hypot(gap.to.x - gap.from.x, gap.to.y - gap.from.y);
      expect(width).toBeGreaterThan(BODY_HALF_WIDTH * 2);
    }
    // 리드는 서쪽 틈으로 들어간다.
    for (const desk of DESKS.filter((d) => d.head)) {
      const through = PARTITION_GAPS.some(
        (g) =>
          g.zone === desk.zone &&
          g.from.x === g.to.x &&
          g.from.y < desk.seat.y &&
          desk.seat.y < g.to.y,
      );
      expect(through, `lead ${desk.id}`).toBe(true);
    }
  });

  it("칸막이는 가로 복도(y 66·170)에서도 몸 반폭 이상 떨어진다", () => {
    for (const s of PARTITION_SEGMENTS) {
      const r = rectOf(s.at, s.footprint);
      for (const y of CORRIDORS) {
        const xs = edges()
          .filter(([a, b]) => a.y === y && b.y === y)
          .flatMap(([a, b]) => [a.x, b.x]);
        if (r.x1 <= Math.min(...xs) || Math.max(...xs) <= r.x0) continue;
        const gap = Math.max(r.z0 - y, y - r.z1);
        expect(gap, `${JSON.stringify(s.at)} ↔ y ${y}`).toBeGreaterThanOrEqual(
          BODY_HALF_WIDTH,
        );
      }
    }
  });
});

describe("소품 — 파일 캐비닛·냉온수기·화이트보드·골판지 상자", () => {
  it("모두 PROPS에 막는 바닥 발자국으로 있다", () => {
    const count = (model: string) =>
      PROPS.filter((p) => p.model === model && p.blocks).length;
    expect(count("filing-cabinet")).toBeGreaterThanOrEqual(2);
    expect(count("water-cooler")).toBe(1);
    expect(count("whiteboard")).toBe(1);
    expect(
      count("cardboard-box-closed") + count("cardboard-box-open"),
    ).toBeGreaterThanOrEqual(4);
    // 시대에 어긋나는 Kenney 모델은 놓지 않는다.
    for (const model of ["laptop", "desk", "bookcase-open"]) {
      expect(
        PROPS.filter((p) => p.model === model),
        model,
      ).toHaveLength(0);
    }
  });
});

describe("막히지 않은 길 — Review Focus 3", () => {
  it("막는 가구·칸막이(앞 칸막이 포함)를 지나지 않는 간선만으로 문에서 모든 자리·칸에 닿는다", () => {
    const rects = PROPS.filter((p) => p.blocks).map((p) =>
      rectOf(p.at, p.footprint, 1),
    );
    const open = WAYPOINTS.edges.filter(([a, b]) => {
      const p = WAYPOINTS.nodes[a];
      const q = WAYPOINTS.nodes[b];
      if (p === undefined || q === undefined) return false;
      return !rects.some((r) => crosses(r, p, q));
    });
    const key = (p: Point) => `${p.x},${p.y}`;
    const start = WAYPOINTS.nodes.findIndex((n) => key(n) === key(DOOR));
    expect(start).toBeGreaterThanOrEqual(0);
    const seen = new Set<number>([start]);
    const queue = [start];
    while (queue.length > 0) {
      const current = queue.shift() ?? start;
      for (const [a, b] of open) {
        const next = a === current ? b : b === current ? a : -1;
        if (next >= 0 && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    const reached = new Set(
      [...seen].map((i) => key(WAYPOINTS.nodes[i] ?? DOOR)),
    );
    const targets = [
      ...REST_SLOTS.map((s) => s.point),
      ...Object.values(ZONE_SLOTS).flat(),
      ...DESKS.map((d) => d.seat),
    ];
    for (const t of targets) expect(reached.has(key(t)), key(t)).toBe(true);
  });
});
