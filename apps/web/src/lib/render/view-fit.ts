/**
 * 화면 맞춤 — 직교 카메라가 사무실 영역에 방 전체(벽·받침 포함)가 드는 가장 큰 확대로
 * 꽉 차게 한다(설계 §5.2). 남는 곳은 방 밖 배경뿐이다(레터박스 띠 없음).
 * three를 모른다: 카메라 축은 three `lookAt`과 같게 직접 계산하고, 오버레이(말풍선·
 * 이름표)는 `project`로 월드 점을 CSS px로 옮긴다. `render3d/camera-rig.ts`가 같은 값을
 * three 카메라에 넣는다(`camera-rig.test.ts`가 두 투영이 같은지 본다).
 */

import type { Point } from "./office-layout.ts";
import { OFFICE_HEIGHT, OFFICE_WIDTH, TILE } from "./office-layout.ts";
import { WALL_HEIGHT } from "./world-heights.ts";

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** 방(월드 1 = 1타일) — 바닥 30×18, 벽 높이(실제 벽 모델 높이)·받침 깊이, 상자 둘레 여유. */
export const ROOM = {
  width: OFFICE_WIDTH / TILE,
  depth: OFFICE_HEIGHT / TILE,
  wallHeight: WALL_HEIGHT,
  baseDepth: 0.5,
  margin: 0.3,
} as const;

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

/** 방 상자 둘레의 여유 배율 — 가장자리가 화면 끝에 붙지 않게. */
export const FIT_PADDING = 1.04;
/** 작은 창 기준 배율(`SMALL_PX_PER_UNIT`)을 정할 때 쓰는 기준 폭. */
export const SMALL_OFFICE_CSS_WIDTH = 720;

/** 논리 px(바닥 평면) → 월드 — x는 x, 논리 y는 z, `height`는 y. */
export function worldOf(p: Point, height = 0): WorldPoint {
  return { x: p.x / TILE, y: height, z: p.y / TILE };
}

export interface ViewFit {
  readonly cssWidth: number;
  readonly cssHeight: number;
  /** 카메라가 보는 점 = 방 상자 가운데. 화면 가운데에 온다. */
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
  x: -ROOM.margin,
  y: -ROOM.baseDepth,
  z: -ROOM.margin,
};
const BOX_MAX: WorldPoint = {
  x: ROOM.width + ROOM.margin,
  y: ROOM.wallHeight,
  z: ROOM.depth + ROOM.margin,
};
const TARGET: WorldPoint = {
  x: (BOX_MIN.x + BOX_MAX.x) / 2,
  y: (BOX_MIN.y + BOX_MAX.y) / 2,
  z: (BOX_MIN.z + BOX_MAX.z) / 2,
};

/** 창 비율과 상관없는 방 상자의 투영 반폭·반높이(여유 포함). */
function boxExtent(): { readonly x: number; readonly y: number } {
  let x = 0;
  let y = 0;
  for (const cx of [BOX_MIN.x, BOX_MAX.x]) {
    for (const cy of [BOX_MIN.y, BOX_MAX.y]) {
      for (const cz of [BOX_MIN.z, BOX_MAX.z]) {
        const d = minus({ x: cx, y: cy, z: cz }, TARGET);
        x = Math.max(x, Math.abs(dot(d, AXIS_X)));
        y = Math.max(y, Math.abs(dot(d, AXIS_Y)));
      }
    }
  }
  return { x: x * FIT_PADDING, y: y * FIT_PADDING };
}

const EXTENT = boxExtent();

/** 사무실 CSS 폭이 720일 때, 방이 폭에 맞으면(창이 충분히 높으면) 되는 방 배율. */
export const SMALL_PX_PER_UNIT = SMALL_OFFICE_CSS_WIDTH / (2 * EXTENT.x);

export function fitView(cssWidth: number, cssHeight: number): ViewFit {
  const width = safeSize(cssWidth);
  const height = safeSize(cssHeight);
  const aspect = width / height;
  // 방이 드는 쪽에 맞추고, 남는 쪽(짧은 쪽)을 창 비율만큼 늘린다.
  const fitsWidth = EXTENT.x / EXTENT.y > aspect;
  const halfWidth = fitsWidth ? EXTENT.x : EXTENT.y * aspect;
  const halfHeight = fitsWidth ? EXTENT.x / aspect : EXTENT.y;
  const pxPerUnit = height / (2 * halfHeight);
  return {
    cssWidth: width,
    cssHeight: height,
    target: TARGET,
    halfWidth,
    halfHeight,
    pxPerUnit,
    logicalScale: pxPerUnit / TILE,
    small: pxPerUnit < SMALL_PX_PER_UNIT - 1e-9,
    project(p) {
      const d = minus(p, TARGET);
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
