/**
 * 3D 가구 배치 — 4단계 2D 배치(설계 §3.4)를 Kenney 모델 목록으로. three를 모른다.
 * 좌표는 논리 px(바닥 평면, `worldOf`로 월드). 렌더러(`furniture.ts`)는 모델을 `footprint`
 * 상자 안에 균등 배율(긴 쪽 기준)로 맞춰 `at` 가운데·`elevation`(월드) 높이에 놓는다.
 * 발자국 = GLB 바닥 크기 × 배율이라 가구는 모두 `FURNITURE_SCALE`, 벽은 조각 폭의 배율.
 * 가구가 길(`WAYPOINTS`)·문·칸을 막지 않는지는 `office-props.test.ts`가 본다.
 * 키트에 없는 게시판·화이트보드·시계·우편함은 코드 도형(`wall-boards.ts`).
 */

import {
  DESKS,
  DOOR,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
  SIGN_SIZE,
  TILE,
  ZONE_SIGNS,
  ZONE_SLOTS,
  type Point,
} from "../render/office-layout.ts";
import type { WorldPoint } from "../render/view-fit.ts";
import {
  DESK_TOP_HEIGHT,
  FURNITURE_SCALE,
  WALL_PIECE_WIDTH,
} from "../render/world-heights.ts";
import type { FurnitureModel } from "./asset-manifest.ts";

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
  readonly model: FurnitureModel;
  readonly at: Point;
  readonly facing: Facing;
  readonly footprint: Footprint;
  readonly elevation: number;
  readonly blocks: boolean;
}

/**
 * 앉은 사람이 보는 쪽 — 카메라(남동) 쪽인 동쪽이라 얼굴이 3/4 정면으로 보인다. 책상·노트북은
 * 자리 동쪽, 노트북 화면은 사람(서쪽)을 보고 뚜껑 뒷면이 카메라 쪽(상태색 불빛).
 */
export const SEATED_FACING: Facing = "east";
/** 노트북(책상 모니터) 상자 가운데 = 자리 + 이 값(논리 px) — 자판이 손(자리 + 9) 밑에 온다. */
export const MONITOR_OFFSET: Point = { x: 12, y: 0 };
/** 노트북 배율 — 가구 배율의 1.5배. 인형 비율 캐릭터 손에 맞고, 뚜껑 뒷면 불빛이 보일 만큼. */
export const LAPTOP_SCALE = FURNITURE_SCALE * 1.5;

/** GLB 바닥 크기(x, z) — 앞면 +z 기준, 키트 파일에서 잰 값. */
const BASE = {
  "bookcase-closed-wide": [0.8, 0.25],
  "bookcase-open": [0.4, 0.25],
  "cardboard-box-closed": [0.212, 0.212],
  "cardboard-box-open": [0.372, 0.212],
  "chair-cushion": [0.2, 0.2],
  "chair-desk": [0.335, 0.314],
  desk: [0.734, 0.392],
  "kitchen-bar": [0.43, 0.21],
  "kitchen-coffee-machine": [0.19, 0.24],
  laptop: [0.264, 0.24],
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

function place(
  model: Placed,
  at: Point,
  facing: Facing,
  options: Options = {},
): Prop {
  const [x, z] = BASE[model];
  const px = (options.scale ?? FURNITURE_SCALE) * TILE;
  const turned = facing === "east" || facing === "west";
  const [width, depth] = turned ? [z * px, x * px] : [x * px, z * px];
  return {
    model,
    at,
    facing,
    footprint: { width, depth },
    elevation: options.elevation ?? 0,
    blocks: options.blocks ?? true,
  };
}

/** 깔개 — 긴 쪽(x)을 `long` px에 맞춘다. */
function rug(model: "rug-rectangle" | "rug-round", at: Point, long: number) {
  const scale = long / TILE / BASE[model][0];
  return place(model, at, "south", { scale, blocks: false });
}

function shift(p: Point, dx: number, dy = 0): Point {
  return { x: p.x + dx, y: p.y + dy };
}

/** 자리 + 책상 — 책상 앞면·노트북 자판은 사람(서쪽)을 본다. 책상 동쪽 끝 = 자리 + 19.5라
 * 동쪽 끝 자리(구역 원점 + 100)에서 세로 통로(x 210·350)까지 6.5px — 몸 반폭(6) 이상. */
function deskSet(seat: Point): Prop[] {
  return [
    place("chair-desk", seat, SEATED_FACING, { blocks: false }),
    place("desk", shift(seat, 12), "west"),
    place("laptop", shift(seat, MONITOR_OFFSET.x, MONITOR_OFFSET.y), "west", {
      scale: LAPTOP_SCALE,
      elevation: DESK_TOP_HEIGHT,
      blocks: false,
    }),
  ];
}

const WALL_SCALE = WALL_PIECE_WIDTH / TILE;
/** 벽 조각 가운데가 벽 선(z = 0·x = 0)에서 떨어진 거리(px) — 창·문틀 두께까지 방 안에. */
const WALL_INSET = 1.4;
/** 벽 안쪽 면(월드) — 조각 GLB의 z = 0 면은 상자 가운데보다 0.025 앞. 판은 여기 붙는다. */
export const WALL_FACE = WALL_INSET / TILE + 0.025 * WALL_SCALE;
/** 창 조각 — 4단계 창(x 100·154·236·284, 폭 32)에 가장 가까운 조각. 10번(300~330)은 `+N팀` 판. */
const WINDOW_PIECES: ReadonlySet<number> = new Set([3, 5, 8, 9]);

function northWall(): Prop[] {
  return Array.from({ length: OFFICE_WIDTH / WALL_PIECE_WIDTH }, (_, i) => {
    const x0 = i * WALL_PIECE_WIDTH;
    const door = x0 <= DOOR.x && DOOR.x < x0 + WALL_PIECE_WIDTH;
    const model = door
      ? "wall-doorway"
      : WINDOW_PIECES.has(i)
        ? "wall-window"
        : "wall";
    const at = { x: x0 + WALL_PIECE_WIDTH / 2, y: WALL_INSET };
    return place(model, at, "south", { scale: WALL_SCALE });
  });
}

/** 서쪽 벽 — 마지막 조각은 남쪽 끝에 맞춰 앞 조각과 겹친다(같은 민벽이라 티 나지 않음). */
function westWall(): Prop[] {
  const count = Math.ceil(OFFICE_HEIGHT / WALL_PIECE_WIDTH);
  return Array.from({ length: count }, (_, i) => {
    const z0 = Math.min(i * WALL_PIECE_WIDTH, OFFICE_HEIGHT - WALL_PIECE_WIDTH);
    const at = { x: WALL_INSET, y: z0 + WALL_PIECE_WIDTH / 2 };
    return place("wall", at, "east", { scale: WALL_SCALE });
  });
}

/** 북서 자료실·서쪽 파쇄기와 서류 상자. */
function westSide(): Prop[] {
  return [
    place("bookcase-closed-wide", { x: 18, y: 7.5 }, "south"),
    place("bookcase-open", { x: 41.5, y: 7.5 }, "south"),
    place("bookcase-open", { x: 57.5, y: 7.5 }, "south"),
    // 파쇄기 — 키트에 가장 가까운 것은 금속 휴지통.
    place("trashcan", { x: 12, y: ZONE_SLOTS.shredder[0]?.y ?? 122 }, "east"),
    place("cardboard-box-closed", { x: 12, y: 148 }, "east"),
    place("cardboard-box-open", { x: 27, y: 150 }, "south"),
  ];
}

function meetingRoom(): Prop[] {
  const center = { x: 416, y: 90 };
  return [
    rug("rug-rectangle", center, 80),
    place("table", center, "south"),
    ...ZONE_SLOTS.meeting.map((slot) =>
      place("chair-cushion", slot, slot.y < center.y ? "south" : "north", {
        blocks: false,
      }),
    ),
  ];
}

/** 휴게 — 소파는 소파 칸이 앉는 면, 카운터는 카운터 칸 남쪽(쉼 줄 y 190을 막지 않게). */
function lounge(): Prop[] {
  const sofa = REST_SLOTS.filter((slot) => slot.seat === "sofa");
  const counter = REST_SLOTS.filter((slot) => slot.seat === "counter");
  const sofaX = sofa.reduce((sum, s) => sum + s.point.x, 0) / sofa.length;
  return [
    rug("rug-round", { x: sofaX, y: 188 }, 64),
    place("lounge-sofa", { x: sofaX, y: 164 }, "south", { blocks: false }),
    place("table-coffee", { x: sofaX, y: 210 }, "south"),
    ...counter.map((slot) =>
      place("kitchen-bar", shift(slot.point, 0, 9), "north"),
    ),
    place("kitchen-coffee-machine", { x: 452, y: 199 }, "north", {
      elevation: 0.42 * FURNITURE_SCALE, // 카운터(GLB 높이 0.42) 위
      blocks: false,
    }),
  ];
}

export const PROPS: readonly Prop[] = [
  ...northWall(),
  ...westWall(),
  rug("rug-rectangle", { x: DOOR.x, y: 12 }, 24),
  ...westSide(),
  ...DESKS.flatMap((desk) => deskSet(desk.seat)),
  ...meetingRoom(),
  ...lounge(),
  place("potted-plant", { x: 48, y: 274 }, "south"),
  place("potted-plant", { x: 368, y: 274 }, "south"),
  place("potted-plant", { x: 460, y: 274 }, "south"),
];

/** 구역 팻말 판 발자국 — 판은 얇다(기둥 받침까지 3px). */
const SIGN_DEPTH = 3;

export const SIGN_FOOTPRINTS: readonly {
  readonly at: Point;
  readonly footprint: Footprint;
}[] = ZONE_SIGNS.map((sign) => ({
  at: shift(sign, SIGN_SIZE.width / 2, SIGN_SIZE.height / 2),
  footprint: { width: SIGN_SIZE.width, depth: SIGN_DEPTH },
}));
