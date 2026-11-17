/**
 * 가구 배치 테스트에서 함께 쓰는 바닥 사각형 도우미(논리 px) — 발자국·겹침·선분 지나감.
 * 테스트 파일만 import한다(앱 코드는 쓰지 않음).
 */

import type { Point } from "../render/office-layout.ts";
import type { Footprint } from "./prop-place.ts";

export interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export function rectOf(at: Point, footprint: Footprint, shrink = 0): Rect {
  return {
    x0: at.x - footprint.width / 2 + shrink,
    x1: at.x + footprint.width / 2 - shrink,
    z0: at.y - footprint.depth / 2 + shrink,
    z1: at.y + footprint.depth / 2 - shrink,
  };
}

function isEmpty(r: Rect): boolean {
  return r.x0 >= r.x1 || r.z0 >= r.z1;
}

export function overlaps(a: Rect, b: Rect): boolean {
  if (isEmpty(a) || isEmpty(b)) return false;
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

export function covers(r: Rect, p: Point): boolean {
  return r.x0 < p.x && p.x < r.x1 && r.z0 < p.y && p.y < r.z1;
}

/** 선분 a→b가 사각형 안을 지나는가(Liang–Barsky). */
export function crosses(r: Rect, a: Point, b: Point): boolean {
  if (isEmpty(r)) return false;
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.y - a.y;
  const checks: readonly (readonly [number, number])[] = [
    [-dx, a.x - r.x0],
    [dx, r.x1 - a.x],
    [-dz, a.y - r.z0],
    [dz, r.z1 - a.y],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q <= 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 >= t1) return false;
  }
  return true;
}
