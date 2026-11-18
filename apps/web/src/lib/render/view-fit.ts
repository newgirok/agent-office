/**
 * 화면 맞춤 — 직교 카메라가 사무실 영역에 방 전체(바닥 윗면~벽 높이, 벽 두께 포함)와
 * 말풍선·이름표가 뻗는 자리까지 드는 가장 큰 확대로 꽉 차게 한다(5단계 설계 §5.2, 8단계 §2).
 * 남는 곳은 방 밖 건물 바닥이다(레터박스 띠 없음). 받침이 없어 7단계보다 방이 크다 — 작은
 * 창에서는 말풍선·이름표 자리(CSS px 고정)가 하한이 되고, 내용을 세로 가운데에 둔다.
 * three를 모른다: 카메라 축은 three `lookAt`과 같게 직접 계산하고, 오버레이(말풍선·
 * 이름표)는 `project`로 월드 점을 CSS px로 옮긴다. `render3d/camera-rig.ts`가 같은 값을
 * three 카메라에 넣는다(`camera-rig.test.ts`가 두 투영이 같은지 본다).
 */

import type { Point } from "./office-layout.ts";
import {
  DESKS,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
  TILE,
  ZONE_SLOTS,
} from "./office-layout.ts";
import { WAYPOINTS } from "./office-paths.ts";
import {
  HEAD_HEIGHT_SEATED,
  HEAD_HEIGHT_STANDING,
  WALL_HEIGHT,
} from "./world-heights.ts";

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** 방(월드 1 = 1타일) — 바닥 30×18, 벽 높이(실제 벽 모델 높이), 벽 두께(바닥 가장자리 바깥,
 * 방 상자 둘레 여유이기도 하다). 방 밖은 건물 바닥이 이어져 받침이 없다(8단계). */
export const ROOM = {
  width: OFFICE_WIDTH / TILE,
  depth: OFFICE_HEIGHT / TILE,
  wallHeight: WALL_HEIGHT,
  wallThickness: 0.22,
} as const;

/**
 * 말풍선·이름표가 기준점에서 화면으로 뻗는 CSS px(창 배율과 상관없이 고정) — 맞춤의 하한.
 * 위: 머리 위 점 → 기다림 말풍선 위끝(아이콘 자리 11칸 × 2 + 4, 느낌표 8, 상태 테두리 말풍선
 * 24). 아래: 발 점 + 1논리 px → 상태 테두리 이름표 아래끝(14 + 2 × 2). `view-fit-safe.test.ts`가
 * 실제 오버레이와 맞는지 본다.
 */
export const OVERLAY_REACH = { abovePx: 58, belowPx: 18 } as const;

function normalize(v: WorldPoint): WorldPoint {
  const length = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function cross(a: WorldPoint, b: WorldPoint): WorldPoint {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: WorldPoint, b: WorldPoint): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function minus(a: WorldPoint, b: WorldPoint): WorldPoint {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

/** 방 가운데에서 카메라 쪽으로 — 시제품 구도(아이소메트릭 근처). */
export const CAMERA_DIRECTION: WorldPoint = normalize({ x: 1, y: 0.86, z: 1 });

/** three `lookAt`과 같은 카메라 축 — z는 카메라 쪽, x는 화면 오른쪽, y는 화면 위. */
const AXIS_Z = CAMERA_DIRECTION;
const AXIS_X = normalize(cross({ x: 0, y: 1, z: 0 }, AXIS_Z));
const AXIS_Y = cross(AXIS_Z, AXIS_X);

/** 작은 창 기준 배율(`SMALL_PX_PER_UNIT`)을 정할 때 쓰는 기준 폭. */
export const SMALL_OFFICE_CSS_WIDTH = 720;

/** 논리 px(바닥 평면) → 월드 — x는 x, 논리 y는 z, `height`는 y. */
export function worldOf(p: Point, height = 0): WorldPoint {
  return { x: p.x / TILE, y: height, z: p.y / TILE };
}

export interface ViewFit {
  readonly cssWidth: number;
  readonly cssHeight: number;
  /** 카메라가 보는 점 — 화면 가운데에 온다. 가로는 방 상자 가운데, 세로는 내용 가운데. */
  readonly target: WorldPoint;
  /** 직교 카메라 반폭·반높이(월드 단위). */
  readonly halfWidth: number;
  readonly halfHeight: number;
  /** 월드 1단위가 몇 CSS px인지. */
  readonly pxPerUnit: number;
  /** 논리 px 하나가 몇 CSS px인지(= pxPerUnit / 16). */
  readonly logicalScale: number;
  readonly small: boolean;
  /** 월드 점 → 사무실 영역 왼쪽 위 기준 CSS px. */
  project(p: WorldPoint): ScreenPoint;
}

function safeSize(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

const BOX_MIN: WorldPoint = {
  x: -ROOM.wallThickness,
  y: 0,
  z: -ROOM.wallThickness,
};
const BOX_MAX: WorldPoint = {
  x: ROOM.width + ROOM.wallThickness,
  y: ROOM.wallHeight,
  z: ROOM.depth + ROOM.wallThickness,
};
/** 방 상자 가운데 — 화면 가로 가운데에 온다. */
const BOX_CENTER: WorldPoint = {
  x: (BOX_MIN.x + BOX_MAX.x) / 2,
  y: (BOX_MIN.y + BOX_MAX.y) / 2,
  z: (BOX_MIN.z + BOX_MAX.z) / 2,
};

/** 방 상자 가운데에서 화면 축으로 잰 값(월드) — 창 비율과 상관없다. */
function boxExtent(): { readonly x: number; readonly y: number } {
  let x = 0;
  let y = 0;
  for (const cx of [BOX_MIN.x, BOX_MAX.x]) {
    for (const cy of [BOX_MIN.y, BOX_MAX.y]) {
      for (const cz of [BOX_MIN.z, BOX_MAX.z]) {
        const d = minus({ x: cx, y: cy, z: cz }, BOX_CENTER);
        x = Math.max(x, Math.abs(dot(d, AXIS_X)));
        y = Math.max(y, Math.abs(dot(d, AXIS_Y)));
      }
    }
  }
  return { x, y };
}

const EXTENT = boxExtent();

/** 방 가운데 위로 가장 높은 머리 위 점, 아래로 가장 낮은 발 점(+ 이름표 1논리 px) — 월드. */
function overlayExtent(): { readonly top: number; readonly bottom: number } {
  const standing = [
    ...WAYPOINTS.nodes,
    ...Object.values(ZONE_SLOTS).flat(),
    ...REST_SLOTS.map((slot) => slot.point),
  ];
  const up = (p: WorldPoint): number => dot(minus(p, BOX_CENTER), AXIS_Y);
  const heads = [
    ...standing.map((p) => up(worldOf(p, HEAD_HEIGHT_STANDING))),
    ...DESKS.map((desk) => up(worldOf(desk.seat, HEAD_HEIGHT_SEATED))),
  ];
  const feet = [...standing, ...DESKS.map((desk) => desk.seat)].map((p) =>
    up(worldOf(p)),
  );
  return { top: Math.max(...heads), bottom: 1 / TILE - Math.min(...feet) };
}

const REACH = overlayExtent();

/** 세로로 방 상자와 말풍선·이름표 자리가 모두 드는 가장 큰 배율. 위·아래 끝은 각각
 * 상자 끝과 말풍선(이름표) 끝 중 먼 쪽 — 그 네 짝 모두 높이 안에 들어야 한다. */
function heightScale(height: number): number {
  const { abovePx: above, belowPx: below } = OVERLAY_REACH;
  const scale = Math.min(
    height / (2 * EXTENT.y),
    (height - above) / (REACH.top + EXTENT.y),
    (height - below) / (EXTENT.y + REACH.bottom),
    (height - above - below) / (REACH.top + REACH.bottom),
  );
  // 말풍선 자리조차 안 드는 아주 낮은 창 — 방만 맞춘다.
  return scale > 0 ? scale : height / (2 * EXTENT.y);
}

/** 사무실 CSS 폭이 720일 때, 방이 폭에 맞으면(창이 충분히 높으면) 되는 방 배율. */
export const SMALL_PX_PER_UNIT = SMALL_OFFICE_CSS_WIDTH / (2 * EXTENT.x);

export function fitView(cssWidth: number, cssHeight: number): ViewFit {
  const width = safeSize(cssWidth);
  const height = safeSize(cssHeight);
  const pxPerUnit = Math.min(width / (2 * EXTENT.x), heightScale(height));
  // 방 가운데 위·아래로 내용(방 상자 ∪ 말풍선·이름표)이 뻗는 px — 내용을 세로 가운데에.
  const above = Math.max(
    EXTENT.y * pxPerUnit,
    REACH.top * pxPerUnit + OVERLAY_REACH.abovePx,
  );
  const below = Math.max(
    EXTENT.y * pxPerUnit,
    REACH.bottom * pxPerUnit + OVERLAY_REACH.belowPx,
  );
  // 방 가운데가 화면 가운데보다 아래로 (above − below) / 2 px — 카메라가 보는 점을 그만큼 위로.
  const lift = (above - below) / 2 / pxPerUnit;
  const target: WorldPoint = {
    x: BOX_CENTER.x + AXIS_Y.x * lift,
    y: BOX_CENTER.y + AXIS_Y.y * lift,
    z: BOX_CENTER.z + AXIS_Y.z * lift,
  };
  return {
    cssWidth: width,
    cssHeight: height,
    target,
    halfWidth: width / (2 * pxPerUnit),
    halfHeight: height / (2 * pxPerUnit),
    pxPerUnit,
    logicalScale: pxPerUnit / TILE,
    small: pxPerUnit < SMALL_PX_PER_UNIT - 1e-9,
    project(p) {
      const d = minus(p, target);
      return {
        x: width / 2 + dot(d, AXIS_X) * pxPerUnit,
        y: height / 2 - dot(d, AXIS_Y) * pxPerUnit,
      };
    },
  };
}

/** 방 배율이 폭 720일 때의 배율(`SMALL_PX_PER_UNIT`) 밑이면 작은 창(이름표·일하는 중 말풍선 숨김). */
export function isSmallOffice(cssWidth: number, cssHeight: number): boolean {
  return fitView(cssWidth, cssHeight).small;
}
