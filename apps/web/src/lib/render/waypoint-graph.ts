/**
 * 길 그래프 만들기 — 점들의 줄(chain)을 받아 같은 좌표는 한 노드로 합치고,
 * 줄에서 이웃한 두 점을 간선으로 잇는다. 배치(`office-layout.ts`)가 쓴다.
 */

import type { Point } from "./office-layout.ts";

export interface WaypointGraph {
  readonly nodes: readonly Point[];
  readonly edges: readonly (readonly [number, number])[];
}

export function buildGraph(
  chains: readonly (readonly Point[])[],
): WaypointGraph {
  const nodes: Point[] = [];
  const indexOf = new Map<string, number>();
  const edges: [number, number][] = [];
  const nodeIndex = (point: Point): number => {
    const key = `${point.x},${point.y}`;
    const found = indexOf.get(key);
    if (found !== undefined) return found;
    nodes.push(point);
    indexOf.set(key, nodes.length - 1);
    return nodes.length - 1;
  };
  for (const chain of chains) {
    chain.forEach((point, i) => {
      const previous = chain[i - 1];
      const current = nodeIndex(point);
      if (previous !== undefined) edges.push([nodeIndex(previous), current]);
    });
  }
  return { nodes, edges };
}
