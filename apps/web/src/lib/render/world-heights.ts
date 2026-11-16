/**
 * 월드 높이(1 = 1타일) — 렌더러(`render3d`)가 모델 크기를 맞추는 값과 오버레이가 투영
 * 기준점을 잡는 값이 같아야 하므로 여기 한 곳에 둔다. three를 모른다.
 *
 * 가구 배율은 4단계 책상 자리에서 정했다: Kenney Furniture Kit 책상(GLB 0.734 × 0.392,
 * 높이 0.384)의 긴 쪽이 자리 간격(40px) 안에 드는 약 1.76타일(28px)이 되는 2.4.
 * 나머지 높이는 시제품(`spike-main.js.txt`, 같은 Kenney 단위)의 값 × 2.4.
 */

import { TILE } from "./office-layout.ts";

/** Kenney Furniture Kit GLB 1단위 → 월드 단위(가구 모두 같은 배율). */
export const FURNITURE_SCALE = 2.4;

/** 책상 윗면 — 모니터·키보드가 놓이는 높이(GLB 책상 높이 0.384 × 배율). */
export const DESK_TOP_HEIGHT = 0.384 * FURNITURE_SCALE;

/**
 * 구역 팻말 판 가운데 높이 — 시제품(0.4)보다 낮은 0.3 × 배율(약 0.72). 팻말이 아래 줄
 * 책상 바로 앞(2px)에 서서, 책상 윗면(0.92) 근처까지만 올라와야 그 줄을 가리지 않는다.
 */
export const SIGN_PLATE_HEIGHT = 0.3 * FURNITURE_SCALE;

/** 벽 조각 하나의 폭(논리 px) — 북쪽 벽 480 = 30px × 16, 문 조각이 `DOOR.x`(350)를 품는다. */
export const WALL_PIECE_WIDTH = 30;

/** 벽 높이 — Kenney 벽(1 × 1.29)을 조각 폭에 맞춘 배율(30/16 = 1.875) 그대로, 약 2.42. */
export const WALL_HEIGHT = 1.29 * (WALL_PIECE_WIDTH / TILE);

/** `+N팀` 판 가운데 높이 — 북쪽 벽 중간(문 위 끝 약 1.84보다 조금 아래, 사람 머리 높이). */
export const TEAM_PLAQUE_HEIGHT = 1.5;
