/**
 * 길 찾기 — 설계 §3.4. `WAYPOINTS`(office-layout.ts) 위에서 가중치 없는
 * BFS(노드 수 최소)로 최단 경로를 구한다. 시작·끝 점은 가장 가까운 노드로
 * 스냅한다.
 */

import type { Point } from "./office-layout.ts";
import { WAYPOINTS } from "./office-layout.ts";

function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

function distance(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function nearestNode(point: Point): number {
  let bestIndex = 0;
  let bestDistance = Infinity;
  WAYPOINTS.nodes.forEach((node, index) => {
    const d = distance(node, point);
    if (d < bestDistance) {
      bestDistance = d;
      bestIndex = index;
    }
  });
  return bestIndex;
}

function neighborsOf(index: number): number[] {
  const out: number[] = [];
  for (const [a, b] of WAYPOINTS.edges) {
    if (a === index) out.push(b);
    else if (b === index) out.push(a);
  }
  return out;
}

/** 가중치 없는 BFS — 노드 수가 가장 적은 길. 시작 노드를 포함해 돌려준다. */
function bfsPath(startNode: number, endNode: number): number[] {
  if (startNode === endNode) return [startNode];

  const previous = new Map<number, number>();
  const seen = new Set<number>([startNode]);
  const queue = [startNode];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    if (current === endNode) break;
    for (const next of neighborsOf(current)) {
      if (!seen.has(next)) {
        seen.add(next);
        previous.set(next, current);
        queue.push(next);
      }
    }
  }

  if (!seen.has(endNode)) return [startNode];

  const path: number[] = [endNode];
  let node = endNode;
  while (node !== startNode) {
    const parent = previous.get(node);
    if (parent === undefined) break;
    path.unshift(parent);
    node = parent;
  }
  return path;
}

function dropLeadingMatch(points: readonly Point[], from: Point): Point[] {
  const [head, ...rest] = points;
  if (head !== undefined && same(head, from)) return rest;
  return [...points];
}

function ensureTrailingMatch(points: readonly Point[], to: Point): Point[] {
  const last = points[points.length - 1];
  if (last !== undefined && same(last, to)) return [...points];
  return [...points, to];
}

/** `from`에서 `to`까지 거쳐 갈 점들(시작점은 빼고, 끝 점은 포함). */
export function findPath(from: Point, to: Point): Point[] {
  if (same(from, to)) return [to];

  const nodePath = bfsPath(nearestNode(from), nearestNode(to));
  const points = nodePath
    .map((index) => WAYPOINTS.nodes[index])
    .filter((point): point is Point => point !== undefined);

  return ensureTrailingMatch(dropLeadingMatch(points, from), to);
}
