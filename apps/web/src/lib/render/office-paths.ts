/**
 * 걷기 길 그래프 — 설계 §3.4 "걷기 길 그래프". 가로 복도 4줄(y=66·122·174·226),
 * 세로 통로 3개(x=64·210·350), 회의 앞(y=108)·쉼(y=190) 줄로 이룬 지점
 * 그래프다. 좌석·구역 칸·쉼 칸·문은 모두 길 노드 자체이거나 가까운 복도에서
 * 가로·세로 직선으로 이어진다.
 */

import type { Point } from "./office-layout.ts";
import { DESKS, DOOR, REST_SLOTS, ZONE_SLOTS } from "./office-layout.ts";
import type { WaypointGraph } from "./waypoint-graph.ts";
import { buildGraph } from "./waypoint-graph.ts";

const CORRIDOR_TOP_1 = 66; // Z0·Z1 위 줄 뒤
const CORRIDOR_MID_1 = 122; // Z0·Z1 아래 줄 뒤
const CORRIDOR_TOP_2 = 174; // Z2·Z3 위 줄 뒤
const CORRIDOR_MID_2 = 226; // Z2·Z3 아래 줄 뒤
const MEETING_FRONT = 108;
const REST_ROW = 190;
const AISLE_RIGHT = 350; // DOOR 아래 세로 통로

function at(x: number, y: number): Point {
  return { x, y };
}

function row(xs: readonly number[], y: number): Point[] {
  return xs.map((x) => at(x, y));
}

function column(x: number, ys: readonly number[]): Point[] {
  return ys.map((y) => at(x, y));
}

/** 책상이 걷기 복도로 내려가는(또는 올라가는) 세로 한 칸. */
function deskApproach(desk: (typeof DESKS)[number]): Point[] {
  const upperRow = desk.zone < 2 ? CORRIDOR_TOP_1 : CORRIDOR_TOP_2;
  const lowerRow = desk.zone < 2 ? CORRIDOR_MID_1 : CORRIDOR_MID_2;
  const isTopRow = desk.id % 6 < 3;
  const corridorY = isTopRow ? upperRow : lowerRow;
  return [at(desk.seat.x, corridorY), desk.seat];
}

const PATH_CHAINS: readonly (readonly Point[])[] = [
  // 가로 복도 4줄.
  row(
    [
      17, 33, 49, 64, 104, 116, 144, 170, 184, 198, 210, 222, 244, 252, 284,
      300, 324, 350, 404, 428,
    ],
    CORRIDOR_TOP_1,
  ),
  row([30, 44, 58, 64, 104, 144, 184, 210, 244, 284, 324, 350], CORRIDOR_MID_1),
  row([64, 104, 144, 184, 210, 244, 284, 324, 350], CORRIDOR_TOP_2),
  row([64, 104, 144, 184, 210, 244, 284, 324, 350], CORRIDOR_MID_2),
  // 세로 통로 — 왼쪽·가운데는 네 복도를 모두 잇고, 오른쪽은 문에서 내려온다.
  column(64, [CORRIDOR_TOP_1, CORRIDOR_MID_1, CORRIDOR_TOP_2, CORRIDOR_MID_2]),
  column(210, [CORRIDOR_TOP_1, CORRIDOR_MID_1, CORRIDOR_TOP_2, CORRIDOR_MID_2]),
  [
    DOOR,
    at(AISLE_RIGHT, CORRIDOR_TOP_1),
    at(AISLE_RIGHT, MEETING_FRONT),
    at(AISLE_RIGHT, CORRIDOR_MID_1),
    at(AISLE_RIGHT, CORRIDOR_TOP_2),
    at(AISLE_RIGHT, REST_ROW),
    at(AISLE_RIGHT, CORRIDOR_MID_2),
  ],
  // 회의 앞 줄.
  row([AISLE_RIGHT, 404, 428], MEETING_FRONT),
  // 회의 테이블 뒤 칸은 위 복도에서 내려간다.
  [at(404, CORRIDOR_TOP_1), at(404, 72)],
  [at(428, CORRIDOR_TOP_1), at(428, 72)],
  // 창가·우편 칸은 위 복도에서 올라간다.
  ...[...ZONE_SLOTS.window, ...ZONE_SLOTS.mailbox].map((slot) => [
    at(slot.x, CORRIDOR_TOP_1),
    slot,
  ]),
  // 쉼 줄 — 소파 칸은 여기서 위로, 카운터 칸은 그대로 이 줄 위에 있다.
  row([AISLE_RIGHT, 396, 416, 436, 452], REST_ROW),
  ...REST_SLOTS.filter((slot) => slot.seat === "sofa").map((slot) => [
    at(slot.point.x, REST_ROW),
    slot.point,
  ]),
  // 좌석은 책상 뒤 복도에서 내려간다.
  ...DESKS.map((desk) => deskApproach(desk)),
];

export const WAYPOINTS: WaypointGraph = buildGraph(PATH_CHAINS);
