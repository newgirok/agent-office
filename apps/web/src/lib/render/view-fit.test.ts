import { describe, expect, it } from "vitest";
import { DESKS, REST_SLOTS, ZONE_SLOTS } from "./office-layout.ts";
import { WAYPOINTS } from "./office-paths.ts";
import type { ScreenPoint, WorldPoint } from "./view-fit.ts";
import {
  CAMERA_DIRECTION,
  OVERLAY_REACH,
  ROOM,
  SMALL_PX_PER_UNIT,
  fitView,
  isSmallOffice,
  worldOf,
} from "./view-fit.ts";
import { HEAD_HEIGHT_SEATED, HEAD_HEIGHT_STANDING } from "./world-heights.ts";

/** 방 상자(바닥 윗면 ~ 벽 높이, 벽 두께까지) 꼭짓점 8개 — 받침은 없다(8단계). */
function roomCorners(): WorldPoint[] {
  const t = ROOM.wallThickness;
  const xs = [-t, ROOM.width + t];
  const ys = [0, ROOM.wallHeight];
  const zs = [-t, ROOM.depth + t];
  return xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => ({ x, y, z }))));
}

/** 말풍선 기준(머리 위)·이름표 기준(발)이 될 수 있는 모든 자리. */
const STANDING = [
  ...WAYPOINTS.nodes,
  ...Object.values(ZONE_SLOTS).flat(),
  ...REST_SLOTS.map((slot) => slot.point),
];
const HEADS: WorldPoint[] = [
  ...STANDING.map((p) => worldOf(p, HEAD_HEIGHT_STANDING)),
  ...DESKS.map((desk) => worldOf(desk.seat, HEAD_HEIGHT_SEATED)),
];
const FEET: WorldPoint[] = [...STANDING, ...DESKS.map((d) => d.seat)].map((p) =>
  worldOf(p),
);

const EPS = 1e-6;

describe("worldOf", () => {
  it("논리 px를 타일 단위 월드로 — x→x, y→z, 높이는 y", () => {
    expect(worldOf({ x: 160, y: 96 })).toEqual({ x: 10, y: 0, z: 6 });
  });

  it("높이를 주면 y에 들어간다", () => {
    const seat = DESKS[0]?.seat ?? { x: 0, y: 0 };
    expect(worldOf(seat, 0.5)).toEqual({ x: 5.5, y: 0.5, z: 7.1875 });
  });
});

it("방은 30×18타일, 카메라는 (1, 0.86, 1) 방향 단위 벡터, 벽 두께 > 0", () => {
  expect(ROOM.width).toBe(30);
  expect(ROOM.depth).toBe(18);
  expect(ROOM.wallThickness).toBeGreaterThan(0);
  const length = Math.hypot(1, 0.86, 1);
  expect(CAMERA_DIRECTION.x).toBeCloseTo(1 / length, 12);
  expect(CAMERA_DIRECTION.y).toBeCloseTo(0.86 / length, 12);
  expect(CAMERA_DIRECTION.z).toBeCloseTo(1 / length, 12);
});

describe.each([
  [960, 576],
  [480, 288],
  [1920, 1009],
  [1920, 388],
  [3840, 600],
  [300, 2000],
])("fitView(%i, %i)", (width, height) => {
  const fit = fitView(width, height);
  const points: ScreenPoint[] = roomCorners().map((p) => fit.project(p));
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  // 내용 = 방 상자 ∪ 말풍선 위끝(머리 위 − abovePx) ∪ 이름표 아래끝(발 + 1논리 px + belowPx).
  const top = Math.min(
    ...ys,
    ...HEADS.map((p) => fit.project(p).y - OVERLAY_REACH.abovePx),
  );
  const bottom = Math.max(
    ...ys,
    ...FEET.map(
      (p) => fit.project(p).y + fit.logicalScale + OVERLAY_REACH.belowPx,
    ),
  );

  it("방 상자 꼭짓점 8개가 모두 화면 안에 든다", () => {
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(-EPS);
      expect(p.x).toBeLessThanOrEqual(width + EPS);
      expect(p.y).toBeGreaterThanOrEqual(-EPS);
      expect(p.y).toBeLessThanOrEqual(height + EPS);
    }
  });

  it("말풍선 위끝·이름표 아래끝 여유까지 화면 안, 세로 가운데", () => {
    expect(top).toBeGreaterThanOrEqual(-EPS);
    expect(bottom).toBeLessThanOrEqual(height + EPS);
    expect(Math.abs(top - (height - bottom))).toBeLessThan(EPS);
  });

  it("가장 큰 확대 — 방 상자가 폭에 꼭 맞거나, 내용이 높이에 꼭 맞는다", () => {
    const spanX = (Math.max(...xs) - Math.min(...xs)) / width;
    const spanY = (bottom - top) / height;
    expect(Math.abs(Math.max(spanX, spanY) - 1)).toBeLessThan(EPS);
  });

  it("방 상자 가운데가 화면 가로 가운데", () => {
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(width / 2, 9);
  });

  it("logicalScale은 pxPerUnit / 16(타일)", () => {
    expect(fit.cssWidth).toBe(width);
    expect(fit.cssHeight).toBe(height);
    expect(fit.logicalScale).toBe(fit.pxPerUnit / 16);
  });
});

/** 7단계 배율(받침 0.5·둘레 0.3·여유 1.04) — 앱 창 960×608·480×320·1920×1009·1920×420의
 * 사무실 영역(띠 32 뺌)과 같은 크기 그대로. */
describe.each([
  [960, 576, 26.5331],
  [480, 288, 13.2665],
  [1920, 977, 45.6697],
  [1920, 388, 18.137],
  [960, 608, 26.5331],
  [480, 320, 13.2665],
  [1920, 1009, 47.1655],
  [1920, 420, 19.6328],
])("fitView(%i, %i) — 7단계보다 크게", (width, height, stage7) => {
  it(`배율 > ${stage7}`, () => {
    expect(fitView(width, height).pxPerUnit).toBeGreaterThan(stage7);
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
  expect(fit.pxPerUnit).toBeGreaterThan(0);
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
