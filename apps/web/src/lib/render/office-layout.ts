/**
 * 사무실 배치 — 설계 §4·§3.4·§5.2·§5.5.
 *
 * 논리 크기 320×192(16px 타일 20×12). 위 두 줄(y < 32)은 벽, 나머지는 바닥.
 * 왼쪽 자료실·파쇄기, 가운데 책상 2줄×3과 창가·우편함·문, 오른쪽 위 회의실,
 * 오른쪽 아래 휴게 공간. 모든 좌표는 논리 px.
 *
 * 걷기 길: 가로 복도 두 줄(y=66 벽 앞, y=122 책상 줄 사이)과 세로 통로 두 줄
 * (x=64 자료실 옆, x=215 문 아래), 회의실 앞(y=108)·휴게 공간(y=160) 줄.
 * 좌석·구역 칸·휴게 칸·문은 모두 길 노드 자체이고, 간선은 모두 가로·세로 직선이다.
 */

import type { WaypointGraph } from "./waypoint-graph.ts";
import { buildGraph } from "./waypoint-graph.ts";

export const OFFICE_WIDTH = 320;
export const OFFICE_HEIGHT = 192;
export const TILE = 16;

/** 논리 px. 캐릭터 자리는 발 위치. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 그릴 가구 — `sprite`는 `OFFICE_SPRITES` 이름, (x, y)는 왼쪽 위. */
export interface Placement {
  readonly sprite: string;
  readonly x: number;
  readonly y: number;
}

/** `seat`은 앉은 캐릭터의 발 기준점, `monitor`는 모니터 그림(12×12)의 왼쪽 위. */
export interface Desk {
  readonly id: number;
  readonly seat: Point;
  readonly monitor: Point;
}

export type ZoneName =
  "library" | "window" | "shredder" | "mailbox" | "meeting";

const WALK_TOP = 66; // 벽 앞 가로 복도
const WALK_MIDDLE = 122; // 책상 두 줄 사이 가로 복도
const WALK_MEETING = 108; // 회의 테이블 앞
const WALK_LOUNGE = 160; // 소파 앞
const AISLE_LEFT = 64; // 자료실 옆 세로 통로
const AISLE_RIGHT = 215; // 문 아래 세로 통로
const AT_WALL = 46; // 창가·우편함 앞에 서는 줄

/** 책상 왼쪽 위(32×17). 위 줄 0~2, 아래 줄 3~5. */
const DESK_ORIGINS: readonly Point[] = [
  { x: 84, y: 84 },
  { x: 124, y: 84 },
  { x: 164, y: 84 },
  { x: 84, y: 136 },
  { x: 124, y: 136 },
  { x: 164, y: 136 },
];

export const DESKS: readonly Desk[] = DESK_ORIGINS.map((origin, id) => ({
  id,
  seat: { x: origin.x + 20, y: origin.y + 7 },
  monitor: { x: origin.x + 2, y: origin.y - 5 },
}));

export const ZONE_SLOTS: Readonly<Record<ZoneName, readonly Point[]>> = {
  library: [
    { x: 17, y: WALK_TOP },
    { x: 33, y: WALK_TOP },
    { x: 49, y: WALK_TOP },
  ],
  window: [
    { x: 98, y: AT_WALL },
    { x: 114, y: AT_WALL },
    { x: 158, y: AT_WALL },
  ],
  shredder: [
    { x: 30, y: WALK_MIDDLE },
    { x: 44, y: WALK_MIDDLE },
    { x: 58, y: WALK_MIDDLE },
  ],
  mailbox: [
    { x: 178, y: AT_WALL },
    { x: 190, y: AT_WALL },
    { x: 202, y: AT_WALL },
  ],
  meeting: [
    { x: 260, y: 72 },
    { x: 284, y: 72 },
    { x: 260, y: WALK_MEETING },
    { x: 284, y: WALK_MEETING },
  ],
};

export const LOUNGE_SLOTS: readonly Point[] = [
  { x: 238, y: WALK_LOUNGE },
  { x: 254, y: WALK_LOUNGE },
  { x: 270, y: WALK_LOUNGE },
  { x: 286, y: WALK_LOUNGE },
];

/** 문 바로 앞 바닥 — 등장·퇴장 지점. */
export const DOOR: Point = { x: AISLE_RIGHT, y: 40 };

function at(x: number, y: number): Point {
  return { x, y };
}

/** 이어진 점들의 줄 — 이웃한 두 점을 간선으로 잇는다. */
const PATH_CHAINS: readonly (readonly Point[])[] = [
  // 벽 앞 복도(왼쪽 → 오른쪽). 0번 노드는 자료실 첫 칸.
  [
    17,
    33,
    49,
    AISLE_LEFT,
    98,
    104,
    114,
    144,
    158,
    178,
    184,
    190,
    202,
    AISLE_RIGHT,
    260,
    284,
  ].map((x) => at(x, WALK_TOP)),
  // 책상 줄 사이 복도
  [30, 44, 58, AISLE_LEFT, 104, 144, 184, AISLE_RIGHT].map((x) =>
    at(x, WALK_MIDDLE),
  ),
  [at(AISLE_LEFT, WALK_TOP), at(AISLE_LEFT, WALK_MIDDLE)],
  [
    DOOR,
    ...[WALK_TOP, WALK_MEETING, WALK_MIDDLE, WALK_LOUNGE].map((y) =>
      at(AISLE_RIGHT, y),
    ),
  ],
  [AISLE_RIGHT, 260, 284].map((x) => at(x, WALK_MEETING)),
  [AISLE_RIGHT, 238, 254, 270, 286].map((x) => at(x, WALK_LOUNGE)),
  // 회의 테이블 뒤 칸
  [at(260, WALK_TOP), at(260, 72)],
  [at(284, WALK_TOP), at(284, 72)],
  // 창가·우편함 칸은 벽 앞 복도에서 위로
  ...[...ZONE_SLOTS.window, ...ZONE_SLOTS.mailbox].map((slot) => [
    at(slot.x, WALK_TOP),
    slot,
  ]),
  // 좌석은 책상 뒤 복도에서 아래로
  ...DESKS.map((desk) => [
    at(desk.seat.x, desk.id < 3 ? WALK_TOP : WALK_MIDDLE),
    desk.seat,
  ]),
];

export const WAYPOINTS: WaypointGraph = buildGraph(PATH_CHAINS);

function place(sprite: string, x: number, y: number): Placement {
  return { sprite, x, y };
}

function tiled(
  sprite: string,
  top: number,
  bottom: number,
  stepX: number,
  stepY: number,
): Placement[] {
  const out: Placement[] = [];
  for (let y = top; y < bottom; y += stepY) {
    for (let x = 0; x < OFFICE_WIDTH; x += stepX) out.push(place(sprite, x, y));
  }
  return out;
}

function deskSet(origin: Point): Placement[] {
  return [
    place("chair", origin.x + 10, origin.y - 7),
    place("desk", origin.x, origin.y),
    place("keyboard", origin.x + 13, origin.y + 2),
  ];
}

/** 그리는 순서 = 뒤에서 앞. 모니터는 상태마다 바뀌므로 여기 없다(`DESKS[].monitor`). */
export const PLACEMENTS: readonly Placement[] = [
  ...tiled("floor", 2 * TILE, OFFICE_HEIGHT, 32, 16),
  ...tiled("wall", 0, 2 * TILE, TILE, 2 * TILE),
  place("rug-meeting", 228, 50),
  place("rug-lounge", 226, 120),
  place("doormat", 204, 33),
  // 벽
  place("bulletin-board", 66, 8),
  place("window", 90, 4),
  place("clock", 126, 9),
  place("window", 142, 4),
  place("mailbox", 178, 8),
  place("door", 206, 2),
  place("whiteboard", 244, 4),
  // 자료실·파쇄기
  place("shelf-a", 2, 8),
  place("shelf-b", 34, 8),
  place("shredder", 6, 106),
  place("cabinet", 6, 140),
  place("cabinet", 26, 140),
  place("papers", 30, 136),
  place("plant", 46, 166),
  // 책상 2줄×3
  ...DESK_ORIGINS.flatMap(deskSet),
  // 회의실
  place("chair-front", 252, 64),
  place("chair-front", 276, 64),
  place("meeting-table", 246, 74),
  place("papers", 256, 78),
  place("mug", 280, 79),
  place("chair", 250, 94),
  place("chair", 274, 94),
  // 휴게 공간
  place("counter", 290, 132),
  place("coffee-machine", 295, 117),
  place("sofa", 232, 124),
  place("coffee-table", 240, 168),
  place("mug", 258, 168),
  place("plant", 300, 166),
  place("plant", 196, 164),
];
