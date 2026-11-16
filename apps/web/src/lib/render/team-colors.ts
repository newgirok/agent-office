/**
 * 팀 강조색(구역 번호 순) — 설계 §2.3. 구역마다 색 하나(팀 색 = 장소 색)가 늘 4개뿐이라
 * 팀 이름 해시보다 덜 겹친다. three를 모른다(값만 — 쓰는 곳은 render3d 깔개·render 이름표).
 */

import { DESKS, ZONE_COUNT } from "./office-layout.ts";

export interface TeamColor {
  readonly accent: string;
  readonly rug: string;
}

/**
 * Paul Tol 정성 팔레트 후보 17색의 모든 4색 조합을 정상·적록(제1·2)·청황 색약 시뮬레이션
 * (Machado 2009)에서 CIELAB 거리로 비교해, 4색끼리·상태색(`#ffd23f`·`#c2413a`·`#4e7447`)과의
 * 최소 거리가 가장 큰 조합(최소 ΔE 25.3)을 골랐다. 깔개 색은 강조색 65% + 크림 35%.
 */
export const TEAM_COLORS: readonly TeamColor[] = [
  { accent: "#33bbee", rug: "#79cee8" },
  { accent: "#aa4499", rug: "#c681b0" },
  { accent: "#332288", rug: "#796aa5" },
  { accent: "#bbbbbb", rug: "#d1cec7" },
] as const satisfies readonly TeamColor[];

if (TEAM_COLORS.length !== ZONE_COUNT) {
  throw new Error("TEAM_COLORS 길이가 ZONE_COUNT와 다르다");
}

/** 책상 id → 구역(책상이 없거나 모르는 id면 null). */
export function zoneOfDesk(deskId: number | null): number | null {
  if (deskId === null) return null;
  return DESKS[deskId]?.zone ?? null;
}

/** 구역 번호 → 팀 색(구역이 없으면 null). */
export function teamColorOf(zone: number | null): TeamColor | null {
  if (zone === null) return null;
  return TEAM_COLORS[zone] ?? null;
}
