/**
 * 경로 따라 걷기 — 설계 §5.2·§3.4. 지점 사이는 직선으로 걷고(길 그래프의
 * 간선은 모두 가로·세로), 걷기 방향은 다음 지점으로의 이동 축과 부호로 정한다.
 */

import type { Point } from "./office-layout.ts";
import { findPath } from "./path.ts";
import type { Pose } from "./sprites/character-sprites.ts";

export type WalkPose = Extract<Pose, `walk-${string}`>;

export interface Walk {
  readonly at: Point;
  readonly path: readonly Point[];
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

function between(value: number, a: number, b: number): boolean {
  return value >= Math.min(a, b) && value <= Math.max(a, b);
}

/** `p`가 가로·세로 선분 a–b 위(끝 포함)에 있는가. */
function onSegment(p: Point, a: Point, b: Point): boolean {
  if (p.x === a.x && a.x === b.x) return between(p.y, a.y, b.y);
  if (p.y === a.y && a.y === b.y) return between(p.x, a.x, b.x);
  return false;
}

/**
 * `from`에서 `to`까지 걸을 점들(시작점 제외). 간선 가운데서 길을 다시 잡으면
 * `findPath`가 가까운 끝 노드로 스냅해 뒤로 갔다 오는 길이 나올 수 있다 —
 * 지금 위치가 첫 두 점 사이 선분 위면 첫 점을 건너뛴다.
 */
export function routeTo(from: Point, to: Point): Point[] {
  if (samePoint(from, to)) return [];
  const path = findPath(from, to);
  const [first, second] = path;
  if (
    first !== undefined &&
    second !== undefined &&
    onSegment(from, first, second)
  ) {
    return path.slice(1);
  }
  return path;
}

/** `distance` px만큼 경로를 따라 걷는다. 지점에 닿으면 남은 거리로 계속. */
export function moveAlong(walk: Walk, distance: number): Walk {
  let at = walk.at;
  const path = [...walk.path];
  let left = distance;
  while (left > 0) {
    const next = path[0];
    if (next === undefined) break;
    const gap = Math.hypot(next.x - at.x, next.y - at.y);
    if (gap <= left) {
      at = next;
      path.shift();
      left -= gap;
    } else {
      const ratio = left / gap;
      at = {
        x: at.x + (next.x - at.x) * ratio,
        y: at.y + (next.y - at.y) * ratio,
      };
      left = 0;
    }
  }
  return { at, path };
}

/** 다음 지점으로 가는 방향의 걷기 자세. 다음 지점이 없으면 앞모습. */
export function walkPose(from: Point, next: Point | undefined): WalkPose {
  if (next === undefined) return "walk-down";
  const dx = next.x - from.x;
  const dy = next.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "walk-right" : "walk-left";
  return dy < 0 ? "walk-up" : "walk-down";
}
