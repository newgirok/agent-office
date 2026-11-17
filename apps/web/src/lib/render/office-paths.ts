/**
 * 걷기 길 그래프 — 설계 §3.4 "걷기 길 그래프", 구역 안은 §3.6(쐐기형 섬). 가로 복도 2줄(위
 * y=66·구역 사이 y=170), 세로 통로 3개(x=64·210·350), 파쇄기(y=122)·회의 앞(y=108)·
 * 쉼(y=190) 줄로 이룬 지점 그래프다. 리드는 서쪽 세로 통로에서 가로로, 멤버는 열 뒤(서쪽)
 * 걷는 줄에서 가로로 자리에 들어간다 — 자리는 모두 막다른 끝이라 남의 의자를 지나지 않는다.
 * 좌석·구역 칸·쉼 칸·문은 모두 길 노드다.
 */

import type { Desk, Point } from "./office-layout.ts";
import { DESKS, DOOR, REST_SLOTS, ZONE_SLOTS } from "./office-layout.ts";
import type { WaypointGraph } from "./waypoint-graph.ts";
import { buildGraph } from "./waypoint-graph.ts";

const CORRIDOR_TOP = 66; // Z0·Z1 북쪽
const CORRIDOR_BETWEEN = 170; // Z0·Z1과 Z2·Z3 사이(Z0·Z1 팻말 남쪽)
const SHREDDER_ROW = 122;
const MEETING_FRONT = 108;
const REST_ROW = 190;
const AISLE_LEFT = 64;
const AISLE_MIDDLE = 210;
const AISLE_RIGHT = 350; // DOOR 아래 세로 통로
/** 멤버 자리 뒤(서쪽) 걷는 줄 — 자리 x − 이 값(의자 서쪽 끝에서 8, 앞 열 책상에서 12.5). */
const BEHIND_SEAT = 14;

function at(x: number, y: number): Point {
  return { x, y };
}

function row(xs: readonly number[], y: number): Point[] {
  return xs.map((x) => at(x, y));
}

function column(x: number, ys: readonly number[]): Point[] {
  return ys.map((y) => at(x, y));
}

function sorted(values: readonly number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

/** 구역 북쪽 가로 복도 — 구역 안 걷는 줄이 여기서 내려간다(팻말이 있는 남쪽은 막힘). */
function northOf(desk: Desk): number {
  return desk.zone < 2 ? CORRIDOR_TOP : CORRIDOR_BETWEEN;
}

/** 자리로 들어가는 가로 한 칸 — 리드는 서쪽 세로 통로에서, 멤버는 열 뒤 걷는 줄에서. */
function entryX(desk: Desk): number {
  if (!desk.head) return desk.seat.x - BEHIND_SEAT;
  return desk.zone % 2 === 0 ? AISLE_LEFT : AISLE_MIDDLE;
}

const members = DESKS.filter((desk) => !desk.head);
const leads = DESKS.filter((desk) => desk.head);

/** 멤버 열 뒤 걷는 줄 — 북쪽 복도에서 그 열 자리 줄까지 내려간다. */
function walkways(): Point[][] {
  const lines = new Map<string, Desk[]>();
  for (const desk of members) {
    const key = `${entryX(desk)},${northOf(desk)}`;
    lines.set(key, [...(lines.get(key) ?? []), desk]);
  }
  return [...lines.values()].map((desks) => {
    const first = desks[0];
    if (first === undefined) return [];
    const ys = sorted(desks.map((desk) => desk.seat.y));
    return column(entryX(first), [northOf(first), ...ys]);
  });
}

function walkwayXs(north: number): number[] {
  return members
    .filter((desk) => northOf(desk) === north)
    .map((desk) => entryX(desk));
}

/** 세로 통로 x에서 가로로 들어가는 리드 자리 줄. */
function leadRows(x: number): number[] {
  return leads.filter((desk) => entryX(desk) === x).map((desk) => desk.seat.y);
}

const PATH_CHAINS: readonly (readonly Point[])[] = [
  // 가로 복도 2줄 — 구역 안 걷는 줄이 붙는 x를 함께 넣는다.
  row(
    sorted([
      17,
      33,
      49,
      AISLE_LEFT,
      116,
      170,
      198,
      AISLE_MIDDLE,
      222,
      252,
      300,
      AISLE_RIGHT,
      404,
      428,
      ...walkwayXs(CORRIDOR_TOP),
    ]),
    CORRIDOR_TOP,
  ),
  row(
    sorted([
      AISLE_LEFT,
      AISLE_MIDDLE,
      AISLE_RIGHT,
      ...walkwayXs(CORRIDOR_BETWEEN),
    ]),
    CORRIDOR_BETWEEN,
  ),
  // 파쇄기 줄은 서쪽 세로 통로에 붙는다.
  row([...ZONE_SLOTS.shredder.map((slot) => slot.x), AISLE_LEFT], SHREDDER_ROW),
  // 세로 통로 — 왼쪽·가운데는 위 복도에서 아래 구역 리드 줄까지, 오른쪽은 문에서 내려온다.
  column(
    AISLE_LEFT,
    sorted([
      CORRIDOR_TOP,
      SHREDDER_ROW,
      CORRIDOR_BETWEEN,
      ...leadRows(AISLE_LEFT),
    ]),
  ),
  column(
    AISLE_MIDDLE,
    sorted([CORRIDOR_TOP, CORRIDOR_BETWEEN, ...leadRows(AISLE_MIDDLE)]),
  ),
  [
    DOOR,
    at(AISLE_RIGHT, CORRIDOR_TOP),
    at(AISLE_RIGHT, MEETING_FRONT),
    at(AISLE_RIGHT, CORRIDOR_BETWEEN),
    at(AISLE_RIGHT, REST_ROW),
  ],
  // 회의 앞 줄.
  row([AISLE_RIGHT, 404, 428], MEETING_FRONT),
  // 회의 테이블 뒤 칸은 위 복도에서 내려간다.
  [at(404, CORRIDOR_TOP), at(404, 72)],
  [at(428, CORRIDOR_TOP), at(428, 72)],
  // 창가·우편 칸은 위 복도에서 올라간다.
  ...[...ZONE_SLOTS.window, ...ZONE_SLOTS.mailbox].map((slot) => [
    at(slot.x, CORRIDOR_TOP),
    slot,
  ]),
  // 쉼 줄 — 소파 칸은 여기서 위로, 카운터 칸은 그대로 이 줄 위에 있다.
  row([AISLE_RIGHT, 396, 416, 436, 452], REST_ROW),
  ...REST_SLOTS.filter((slot) => slot.seat === "sofa").map((slot) => [
    at(slot.point.x, REST_ROW),
    slot.point,
  ]),
  // 구역 안 — 멤버 걷는 줄, 그리고 자리마다 가로 한 칸.
  ...walkways(),
  ...DESKS.map((desk) => [at(entryX(desk), desk.seat.y), desk.seat]),
];

export const WAYPOINTS: WaypointGraph = buildGraph(PATH_CHAINS);
