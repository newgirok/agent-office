/**
 * 가구 하나 놓기 — 모델·방향·발자국(논리 px)을 `Prop`으로(`office-props.ts`에서 나눔 —
 * 파일 250줄). 배치 목록은 `office-props.ts`에 있다. three를 모른다.
 * Kenney 모델(`place`)과 8단계 코드 도형(`retro` — 문짝 책상·CRT·칸막이 등, 조각 목록은
 * `retro-desks.ts`·`retro-props.ts`)을 같은 `Prop`으로 놓아 막기·겹침 검사가 함께 본다.
 */

import { type Point, TILE } from "../render/office-layout.ts";
import type { WorldPoint } from "../render/view-fit.ts";
import { FURNITURE_SCALE } from "../render/world-heights.ts";
import type { FurnitureModel } from "./asset-manifest.ts";
import { LEAD_CHAIR } from "./retro-chair.ts";
import { COMPUTER, DOOR_DESK, type Template } from "./retro-desks.ts";
import {
  FILING_CABINET,
  PARTITION,
  WATER_COOLER,
  WHITEBOARD,
} from "./retro-props.ts";

/** 코드 도형 가구(8단계 설계 §3) — Kenney 모델 파일이 없다. */
export type RetroModel =
  | "door-desk"
  | "computer"
  | "lead-chair"
  | "filing-cabinet"
  | "water-cooler"
  | "whiteboard"
  | "partition";

export type PropModel = FurnitureModel | RetroModel;

export const RETRO_TEMPLATES: Readonly<Record<RetroModel, Template>> = {
  "door-desk": DOOR_DESK,
  computer: COMPUTER,
  "lead-chair": LEAD_CHAIR,
  "filing-cabinet": FILING_CABINET,
  "water-cooler": WATER_COOLER,
  whiteboard: WHITEBOARD,
  partition: PARTITION,
};

/** 모델 앞면이 보는 쪽 — north = −z(북쪽 벽 쪽). */
export type Facing = "north" | "south" | "east" | "west";

/** y축 회전(앞면이 +z인 Kenney 모델을 그쪽으로)·앞면 법선. */
const FACINGS: Readonly<Record<Facing, readonly [number, WorldPoint]>> = {
  south: [0, { x: 0, y: 0, z: 1 }],
  north: [Math.PI, { x: 0, y: 0, z: -1 }],
  east: [Math.PI / 2, { x: 1, y: 0, z: 0 }],
  west: [-Math.PI / 2, { x: -1, y: 0, z: 0 }],
};

export function facingYaw(f: Facing): number {
  return FACINGS[f][0];
}

export function facingNormal(f: Facing): WorldPoint {
  return FACINGS[f][1];
}

/** 논리 px, 회전 뒤 x·z 크기. */
export interface Footprint {
  readonly width: number;
  readonly depth: number;
}

/** `blocks: false` = 깔개·자기 자리 의자·소파(앉는 칸)·책상(카운터) 위 물건. */
export interface Prop {
  readonly model: PropModel;
  readonly at: Point;
  readonly facing: Facing;
  readonly footprint: Footprint;
  readonly elevation: number;
  readonly blocks: boolean;
}

/** GLB 바닥 크기(x, z) — 앞면 +z 기준, 키트 파일에서 잰 값. */
const BASE = {
  "bookcase-closed-wide": [0.8, 0.25],
  "cardboard-box-closed": [0.212, 0.212],
  "cardboard-box-open": [0.372, 0.212],
  "chair-cushion": [0.2, 0.2],
  "chair-desk": [0.335, 0.314],
  "kitchen-bar": [0.43, 0.21],
  "kitchen-coffee-machine": [0.19, 0.24],
  "lounge-sofa": [0.98, 0.41],
  "potted-plant": [0.212, 0.241],
  "rug-rectangle": [1.57, 0.92],
  "rug-round": [0.92, 0.92],
  "table-coffee": [0.661, 0.4],
  table: [0.841, 0.447],
  trashcan: [0.208, 0.234],
  "wall-doorway": [1, 0.089],
  "wall-window": [1, 0.089],
  wall: [1, 0.05],
} as const satisfies Partial<Record<FurnitureModel, readonly [number, number]>>;
type Placed = keyof typeof BASE;

interface Options {
  readonly scale?: number;
  readonly elevation?: number;
  readonly blocks?: boolean;
}

/** 회전 뒤 발자국 — 앞면 +z 기준 (x, z) 크기(px). */
function turnedFootprint(facing: Facing, x: number, z: number): Footprint {
  const turned = facing === "east" || facing === "west";
  return turned ? { width: z, depth: x } : { width: x, depth: z };
}

export function place(
  model: Placed,
  at: Point,
  facing: Facing,
  options: Options = {},
): Prop {
  const [x, z] = BASE[model];
  const px = (options.scale ?? FURNITURE_SCALE) * TILE;
  return {
    model,
    at,
    facing,
    footprint: turnedFootprint(facing, x * px, z * px),
    elevation: options.elevation ?? 0,
    blocks: options.blocks ?? true,
  };
}

/** 코드 도형 하나 — 발자국은 조각 목록의 (x, z) 월드 크기. `length`(px)는 칸막이처럼 x로
 * 늘이는 도형의 길이(조각 목록 x 크기 1 = 1월드). */
export function retro(
  model: RetroModel,
  at: Point,
  facing: Facing,
  options: Omit<Options, "scale"> & { readonly length?: number } = {},
): Prop {
  const [x, z] = RETRO_TEMPLATES[model].footprint;
  const long = options.length === undefined ? x * TILE : options.length * x;
  return {
    model,
    at,
    facing,
    footprint: turnedFootprint(facing, long, z * TILE),
    elevation: options.elevation ?? 0,
    blocks: options.blocks ?? true,
  };
}

/** 깔개 — 긴 쪽(x)을 `long` px에 맞춘다. */
export function rug(
  model: "rug-rectangle" | "rug-round",
  at: Point,
  long: number,
) {
  const scale = long / TILE / BASE[model][0];
  return place(model, at, "south", { scale, blocks: false });
}

export function shift(p: Point, dx: number, dy = 0): Point {
  return { x: p.x + dx, y: p.y + dy };
}
