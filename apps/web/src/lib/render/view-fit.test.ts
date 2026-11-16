import { describe, expect, it } from "vitest";
import { DESKS } from "./office-layout.ts";
import type { ScreenPoint, WorldPoint } from "./view-fit.ts";
import {
  CAMERA_DIRECTION,
  FIT_PADDING,
  ROOM,
  SMALL_PX_PER_UNIT,
  fitView,
  isSmallOffice,
  worldOf,
} from "./view-fit.ts";

/** 방 상자(벽·받침·여유 포함) 꼭짓점 8개. */
function roomCorners(): WorldPoint[] {
  const xs = [-ROOM.margin, ROOM.width + ROOM.margin];
  const ys = [-ROOM.baseDepth, ROOM.wallHeight];
  const zs = [-ROOM.margin, ROOM.depth + ROOM.margin];
  return xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => ({ x, y, z }))));
}

const ROOM_CENTER: WorldPoint = {
  x: ROOM.width / 2,
  y: (ROOM.wallHeight - ROOM.baseDepth) / 2,
  z: ROOM.depth / 2,
};

const EPS = 1e-9;

describe("worldOf", () => {
  it("논리 px를 타일 단위 월드로 — x→x, y→z, 높이는 y", () => {
    expect(worldOf({ x: 160, y: 96 })).toEqual({ x: 10, y: 0, z: 6 });
  });

  it("높이를 주면 y에 들어간다", () => {
    const seat = DESKS[0]?.seat ?? { x: 0, y: 0 };
    expect(worldOf(seat, 0.5)).toEqual({ x: 6.5, y: 0.5, z: 5.6875 });
  });
});

it("방은 30×18타일, 카메라는 (1, 0.86, 1) 방향 단위 벡터", () => {
  expect(ROOM.width).toBe(30);
  expect(ROOM.depth).toBe(18);
  const length = Math.hypot(1, 0.86, 1);
  expect(CAMERA_DIRECTION.x).toBeCloseTo(1 / length, 12);
  expect(CAMERA_DIRECTION.y).toBeCloseTo(0.86 / length, 12);
  expect(CAMERA_DIRECTION.z).toBeCloseTo(1 / length, 12);
});

describe.each([
  [960, 576],
  [480, 288],
  [1920, 1009],
  [3840, 600],
  [300, 2000],
])("fitView(%i, %i)", (width, height) => {
  const fit = fitView(width, height);
  const points: ScreenPoint[] = roomCorners().map((p) => fit.project(p));

  it("방 상자 꼭짓점 8개가 모두 화면 안에 든다", () => {
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(-EPS);
      expect(p.x).toBeLessThanOrEqual(width + EPS);
      expect(p.y).toBeGreaterThanOrEqual(-EPS);
      expect(p.y).toBeLessThanOrEqual(height + EPS);
    }
  });

  it("방이 드는 가장 큰 확대 — 투영 폭/W·높이/H 중 큰 쪽이 1/1.04", () => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const spanX = (Math.max(...xs) - Math.min(...xs)) / width;
    const spanY = (Math.max(...ys) - Math.min(...ys)) / height;
    expect(Math.abs(Math.max(spanX, spanY) - 1 / FIT_PADDING)).toBeLessThan(
      EPS,
    );
  });

  it("방 상자 가운데가 화면 가운데", () => {
    const center = fit.project(ROOM_CENTER);
    expect(center.x).toBeCloseTo(width / 2, 9);
    expect(center.y).toBeCloseTo(height / 2, 9);
  });

  it("logicalScale은 pxPerUnit / 16(타일)", () => {
    expect(fit.cssWidth).toBe(width);
    expect(fit.cssHeight).toBe(height);
    expect(fit.logicalScale).toBe(fit.pxPerUnit / 16);
  });
});

it.each([
  [0, 0],
  [Number.NaN, 100],
  [-5, Number.POSITIVE_INFINITY],
])("fitView(%s, %s) — 크기가 비정상이면 1로 보고 모든 수가 유한", (w, h) => {
  const fit = fitView(w, h);
  const values = [
    fit.cssWidth,
    fit.cssHeight,
    fit.target.x,
    fit.target.y,
    fit.target.z,
    fit.halfWidth,
    fit.halfHeight,
    fit.pxPerUnit,
    fit.logicalScale,
    ...roomCorners().flatMap((p) => {
      const s = fit.project(p);
      return [s.x, s.y];
    }),
  ];
  for (const value of values) expect(Number.isFinite(value)).toBe(true);
});

it("SMALL_PX_PER_UNIT은 폭 720·충분히 높은 창에서 방이 폭에 맞을 때의 배율", () => {
  expect(SMALL_PX_PER_UNIT).toBeCloseTo(fitView(720, 10000).pxPerUnit, 9);
});

describe.each([
  [720, 10000, false],
  [719, 10000, true],
  [1920, 388, true],
  [1200, 288, true],
  [960, 576, false],
  [960, 560, false],
  [3840, 600, false],
  [480, 288, true],
  [Number.NaN, Number.NaN, true],
])("isSmallOffice(%s, %s)", (width, height, expected) => {
  it(`→ ${expected}`, () => {
    expect(isSmallOffice(width, height)).toBe(expected);
  });

  it("fitView(...).small과 같다", () => {
    expect(fitView(width, height).small).toBe(isSmallOffice(width, height));
  });
});
