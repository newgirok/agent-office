/**
 * 3D 가구 배치(`office-props.ts`) — three 없이 배치 데이터만 본다. 가구가 4단계 길·문·칸을
 * 막지 않는 것이 시제품 배치보다 우선이다.
 */

import { describe, expect, it } from "vitest";
import {
  DESKS,
  DOOR,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  ZONE_SLOTS,
  type Point,
} from "../render/office-layout.ts";
import { WAYPOINTS } from "../render/office-paths.ts";
import { CAMERA_DIRECTION } from "../render/view-fit.ts";
import {
  type Footprint,
  facingNormal,
  facingYaw,
  PROPS,
  SEATED_FACING,
  SIGN_FOOTPRINTS,
} from "./office-props.ts";

interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

function rectOf(at: Point, footprint: Footprint, shrink = 0): Rect {
  return {
    x0: at.x - footprint.width / 2 + shrink,
    x1: at.x + footprint.width / 2 - shrink,
    z0: at.y - footprint.depth / 2 + shrink,
    z1: at.y + footprint.depth / 2 - shrink,
  };
}

function isEmpty(r: Rect): boolean {
  return r.x0 >= r.x1 || r.z0 >= r.z1;
}

function overlaps(a: Rect, b: Rect): boolean {
  if (isEmpty(a) || isEmpty(b)) return false;
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

function covers(r: Rect, p: Point): boolean {
  return r.x0 < p.x && p.x < r.x1 && r.z0 < p.y && p.y < r.z1;
}

/** 선분 a→b가 사각형 안을 지나는가(Liang–Barsky). */
function crosses(r: Rect, a: Point, b: Point): boolean {
  if (isEmpty(r)) return false;
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.y - a.y;
  const checks: readonly (readonly [number, number])[] = [
    [-dx, a.x - r.x0],
    [dx, r.x1 - a.x],
    [-dz, a.y - r.z0],
    [dz, r.z1 - a.y],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q <= 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 >= t1) return false;
  }
  return true;
}

const blocking = PROPS.filter((prop) => prop.blocks);
const signRects = SIGN_FOOTPRINTS.map((s) => rectOf(s.at, s.footprint, 1));
const WALLS = new Set(["wall", "wall-window", "wall-doorway"]);
/** 세로 통로 가운데 선(`office-paths.ts`)·캐릭터 몸 반폭(논리 px) — 통로를 걷는 몸이 안 닿을 여유. */
const VERTICAL_AISLES = [64, 210, 350] as const;
const BODY_HALF_WIDTH = 6;

describe("facing", () => {
  it("앞면 +z 기준 yaw — south 0, north π, east π/2, west −π/2", () => {
    expect(facingYaw("south")).toBe(0);
    expect(facingYaw("north")).toBeCloseTo(Math.PI);
    expect(facingYaw("east")).toBeCloseTo(Math.PI / 2);
    expect(facingYaw("west")).toBeCloseTo(-Math.PI / 2);
  });

  it("앉은 사람(east)이 카메라 쪽을 본다 — 노트북 뚜껑 뒷면도 같은 쪽", () => {
    const n = facingNormal("east");
    const d = CAMERA_DIRECTION;
    expect(n.x * d.x + n.y * d.y + n.z * d.z).toBeGreaterThan(0);
    expect(facingNormal("north")).toEqual({ x: 0, y: 0, z: -1 });
    expect(SEATED_FACING).toBe("east");
  });
});

describe("PROPS", () => {
  it("모든 prop·팻말의 발자국이 480×288 안", () => {
    const all = [...PROPS, ...SIGN_FOOTPRINTS];
    for (const item of all) {
      const r = rectOf(item.at, item.footprint);
      expect(r.x0, JSON.stringify(item)).toBeGreaterThanOrEqual(0);
      expect(r.z0, JSON.stringify(item)).toBeGreaterThanOrEqual(0);
      expect(r.x1, JSON.stringify(item)).toBeLessThanOrEqual(OFFICE_WIDTH);
      expect(r.z1, JSON.stringify(item)).toBeLessThanOrEqual(OFFICE_HEIGHT);
    }
    expect(SIGN_FOOTPRINTS).toHaveLength(4);
  });

  it("rug-rectangle이 회의실·문 앞 2개뿐(구역 깔개는 zone-rugs.ts)", () => {
    expect(PROPS.filter((p) => p.model === "rug-rectangle")).toHaveLength(2);
  });

  it("책상마다 의자(at = seat)·책상·노트북(west — 사람 쪽)이 하나씩", () => {
    for (const model of ["chair-desk", "desk", "laptop"]) {
      expect(
        PROPS.filter((p) => p.model === model),
        model,
      ).toHaveLength(24);
    }
    for (const desk of DESKS) {
      const chairs = PROPS.filter(
        (p) =>
          p.model === "chair-desk" &&
          p.at.x === desk.seat.x &&
          p.at.y === desk.seat.y,
      );
      expect(chairs, `desk ${desk.id}`).toHaveLength(1);
    }
    const desks = PROPS.filter((p) => p.model === "desk");
    for (const laptop of PROPS.filter((p) => p.model === "laptop")) {
      expect(laptop.facing).toBe("west");
      // 노트북 발자국이 어느 책상 윗면 안(반올림 여유 0.5px).
      const top = rectOf(laptop.at, laptop.footprint, 0.5);
      const on = desks.some((d) => {
        const r = rectOf(d.at, d.footprint);
        return (
          r.x0 <= top.x0 && top.x1 <= r.x1 && r.z0 <= top.z0 && top.z1 <= r.z1
        );
      });
      expect(on, `laptop@${laptop.at.x},${laptop.at.y}`).toBe(true);
    }
  });

  it("막는 prop·팻말이 길 간선·문·구역 칸·쉼 칸을 막지 않는다", () => {
    const points = [
      DOOR,
      ...Object.values(ZONE_SLOTS).flat(),
      ...REST_SLOTS.map((slot) => slot.point),
    ];
    const rects = [
      ...blocking.map((p) => ({
        name: `${p.model}@${p.at.x},${p.at.y}`,
        rect: rectOf(p.at, p.footprint, 1),
      })),
      ...signRects.map((rect, i) => ({ name: `sign ${i}`, rect })),
    ];
    for (const { name, rect } of rects) {
      for (const [from, to] of WAYPOINTS.edges) {
        const a = WAYPOINTS.nodes[from];
        const b = WAYPOINTS.nodes[to];
        if (a === undefined || b === undefined) continue;
        expect(
          crosses(rect, a, b),
          `${name} × ${a.x},${a.y}→${b.x},${b.y}`,
        ).toBe(false);
      }
      for (const p of points) {
        expect(covers(rect, p), `${name} ⊃ ${p.x},${p.y}`).toBe(false);
      }
    }
  });

  it("바닥의 막는 발자국끼리·팻말과 겹치지 않는다", () => {
    const floor = blocking.filter((p) => p.elevation === 0);
    const rects = [
      ...floor.map((p) => rectOf(p.at, p.footprint, 1)),
      ...signRects,
    ];
    rects.forEach((a, i) => {
      rects.slice(i + 1).forEach((b, j) => {
        expect(overlaps(a, b), `${i} × ${i + 1 + j}`).toBe(false);
      });
    });
  });

  it("세로 통로(x 64·210·350)에서 막는 바닥 발자국·팻말까지 몸 반폭 이상", () => {
    const floor = [
      ...blocking.filter((p) => p.elevation === 0),
      ...SIGN_FOOTPRINTS,
    ].map((p) => rectOf(p.at, p.footprint));
    for (const x of VERTICAL_AISLES) {
      const ys = WAYPOINTS.edges.flatMap(([from, to]) => {
        const a = WAYPOINTS.nodes[from];
        const b = WAYPOINTS.nodes[to];
        return a?.x === x && b?.x === x ? [a.y, b.y] : [];
      });
      expect(ys.length, `aisle ${x}`).toBeGreaterThanOrEqual(6);
      const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
      for (const r of floor.filter((r) => r.z0 < y1 && y0 < r.z1)) {
        const gap = Math.max(r.x0 - x, x - r.x1);
        expect(gap, `aisle ${x} ↔ ${r.x0}~${r.x1}`).toBeGreaterThanOrEqual(
          BODY_HALF_WIDTH,
        );
      }
    }
  });

  it("북쪽 벽 조각이 x 0~480을 빈틈없이 덮고 문 조각이 DOOR.x를 품는다", () => {
    const north = PROPS.filter(
      (p) => WALLS.has(p.model) && p.facing === "south",
    )
      .map((p) => ({ model: p.model, rect: rectOf(p.at, p.footprint) }))
      .sort((a, b) => a.rect.x0 - b.rect.x0);
    let reach = 0;
    for (const piece of north) {
      expect(piece.rect.x0).toBeLessThanOrEqual(reach + 1e-9);
      reach = Math.max(reach, piece.rect.x1);
    }
    expect(north[0]?.rect.x0).toBeCloseTo(0);
    expect(reach).toBeCloseTo(OFFICE_WIDTH);
    const doors = north.filter((p) => p.model === "wall-doorway");
    expect(doors).toHaveLength(1);
    const door = doors[0]?.rect;
    expect(door !== undefined && door.x0 <= DOOR.x && DOOR.x <= door.x1).toBe(
      true,
    );
  });

  it("+N팀 판이 벽 조각 10번(300~330) 안 — 문 조각과 안 겹침", () => {
    expect(TEAM_OVERFLOW.x).toBeGreaterThanOrEqual(300);
    expect(TEAM_OVERFLOW.x + TEAM_OVERFLOW_SIZE.width).toBeLessThanOrEqual(330);
  });
});
