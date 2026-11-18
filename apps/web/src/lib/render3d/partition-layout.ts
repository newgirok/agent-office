/**
 * 팀 구역 칸막이 자리(8단계 설계 §3, 9단계 앞 칸막이) — three를 모른다. 칸막이는 구역의
 * 북·서 둘레(카메라 반대쪽)와 앞(남쪽, 카메라 쪽) 한 조각에 선다. 앞 칸막이는 옛 바닥 팻말
 * 자리(`ZONE_SIGNS`, 폭 96 — 깊이 2.8은 옛 팻말 3보다 얇다)라 길·통로를 새로 막지 않고, 그
 * 앞면에 팀 명판이 붙는다(`sign-boards.ts`). 동쪽은 세로 통로라 시선을 막지 않는다.
 * 길 간선이 둘레를 지나는 곳(북쪽 = 멤버 열 뒤 걷는 줄, 서쪽 = 리드 자리 줄)은 몸 반폭 6 +
 * 2px씩 비워 틈(출입구)을 두고, 북쪽 둘레는 마지막(동쪽) 걷는 줄 앞에서 끝난다 — 먼 열 위
 * 책상이 위 복도에서 6.9px뿐이라 칸막이가 들어갈 자리가 없다(복도 여유 우선).
 *
 * 둘레 선은 구역 원점 기준: 북쪽 z −6(위·사이 복도 y 66·170에서 받침까지 10.6, 리드 곁책상
 * 북쪽 끝 + 1.8까지 7.8), 서쪽 x −6.35(가운데 세로 통로 x 210에서 받침까지 6.25, 리드 곁책상
 * 서쪽 끝 − 4.7까지 0.25), 서쪽 남쪽 끝 + 78(사이 복도까지 8). 받침 두께 2.8px(0.175월드).
 */

import {
  type Point,
  TILE,
  ZONE_ORIGINS,
  ZONE_SIGNS,
} from "../render/office-layout.ts";
import { WAYPOINTS } from "../render/office-paths.ts";
import type { Facing, Footprint } from "./prop-place.ts";
import { PARTITION } from "./retro-props.ts";

export interface PartitionSegment {
  readonly zone: number;
  /** 가운데(논리 px). */
  readonly at: Point;
  /** north 둘레·앞 칸막이 = "south"(x로 뻗음), west 둘레 = "east"(z로 뻗음). */
  readonly facing: Extract<Facing, "south" | "east">;
  /** 길이(논리 px). */
  readonly length: number;
  readonly footprint: Footprint;
}

/** 틈 — 둘레 선 위 비운 구간(from → to). */
export interface PartitionGap {
  readonly zone: number;
  readonly from: Point;
  readonly to: Point;
}

const THICKNESS = PARTITION.footprint[1] * TILE;
const NORTH = -6;
const WEST = -6.35;
const WEST_SOUTH_END = 78;
/** 틈 반폭 — 몸 반폭 6 + 2. */
const GAP_HALF = 8;
/** 서쪽 선은 북쪽 받침 안 0.5에서 시작해 모서리를 잇는다(겹침 검사의 1px 여유 안). */
const CORNER = 0.5;

/** 둘레 선(가로 z = `line`, 또는 세로 x = `line`)을 지나는 간선의 교차 좌표. */
function crossings(axis: "x" | "z", line: number, lo: number, hi: number) {
  const found = WAYPOINTS.edges.flatMap(([a, b]) => {
    const p = WAYPOINTS.nodes[a];
    const q = WAYPOINTS.nodes[b];
    if (p === undefined || q === undefined) return [];
    // 가로 선(z = line)은 세로 간선이, 세로 선(x = line)은 가로 간선이 지난다.
    const [along, across0, across1] =
      axis === "z" ? [p.x, p.y, q.y] : [p.y, p.x, q.x];
    const sameAlong = axis === "z" ? p.x === q.x : p.y === q.y;
    const spans =
      Math.min(across0, across1) < line && line < Math.max(across0, across1);
    return sameAlong && spans && lo < along && along < hi ? [along] : [];
  });
  return [...new Set(found)].sort((a, b) => a - b);
}

/** [start, end]에서 `holes` ± 틈 반폭을 뺀 구간들. */
function split(start: number, end: number, holes: readonly number[]) {
  const pieces: [number, number][] = [];
  let from = start;
  for (const hole of holes) {
    pieces.push([from, hole - GAP_HALF]);
    from = hole + GAP_HALF;
  }
  pieces.push([from, end]);
  return pieces.filter(([a, b]) => b - a > 1);
}

function segment(
  zone: number,
  facing: PartitionSegment["facing"],
  line: number,
  [a, b]: readonly [number, number],
): PartitionSegment {
  const length = b - a;
  const mid = (a + b) / 2;
  return {
    zone,
    facing,
    length,
    at: facing === "south" ? { x: mid, y: line } : { x: line, y: mid },
    footprint:
      facing === "south"
        ? { width: length, depth: THICKNESS }
        : { width: THICKNESS, depth: length },
  };
}

function zoneLayout(origin: Point, zone: number) {
  const north = origin.y + NORTH;
  const west = origin.x + WEST;
  const northStart = west - THICKNESS / 2;
  const walkways = crossings("z", north, northStart, origin.x + 120);
  const last = walkways[walkways.length - 1] ?? origin.x;
  const northHoles = walkways.slice(0, -1);
  const westStart = north - CORNER;
  const westEnd = origin.y + WEST_SOUTH_END;
  const westHoles = crossings("x", west, westStart, westEnd);
  const segments = [
    ...split(northStart, last - GAP_HALF, northHoles).map((r) =>
      segment(zone, "south", north, r),
    ),
    ...split(westStart, westEnd, westHoles).map((r) =>
      segment(zone, "east", west, r),
    ),
  ];
  const gaps: PartitionGap[] = [
    ...northHoles.map((x) => ({
      zone,
      from: { x: x - GAP_HALF, y: north },
      to: { x: x + GAP_HALF, y: north },
    })),
    ...westHoles.map((y) => ({
      zone,
      from: { x: west, y: y - GAP_HALF },
      to: { x: west, y: y + GAP_HALF },
    })),
  ];
  return { segments, gaps };
}

const LAYOUTS = ZONE_ORIGINS.map(zoneLayout);

/** 앞 칸막이 길이(논리 px) — 옛 바닥 팻말 폭. */
const FRONT_LENGTH = 96;

/** 구역마다 앞(카메라 쪽) 칸막이 하나 — 구역 번호 순. */
export const FRONT_PARTITIONS: readonly PartitionSegment[] = ZONE_SIGNS.map(
  (at, zone) =>
    segment(zone, "south", at.y, [
      at.x - FRONT_LENGTH / 2,
      at.x + FRONT_LENGTH / 2,
    ]),
);

export const PARTITION_SEGMENTS: readonly PartitionSegment[] = [
  ...LAYOUTS.flatMap((l) => l.segments),
  ...FRONT_PARTITIONS,
];
export const PARTITION_GAPS: readonly PartitionGap[] = LAYOUTS.flatMap(
  (l) => l.gaps,
);
