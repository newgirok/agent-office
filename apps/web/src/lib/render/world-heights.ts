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

/**
 * 구역 팻말 판 높이(위끝 약 1.17) — 판 뒤(북쪽) 앉은 캐릭터는 카메라 고도(약 31°)에서
 * 높이 약 0.52 밑만 가려진다(좌판 0.79보다 낮음) — 머리·몸은 그대로 보인다.
 */
export const SIGN_PLATE_TALL = 0.9;

/** 팻말·`+N팀` 판 테두리(나무·강조색) 두께. */
export const SIGN_FRAME = 0.04;

/** 벽 조각 하나의 폭(논리 px) — 북쪽 벽 480 = 30px × 16, 문 조각이 `DOOR.x`(350)를 품는다. */
export const WALL_PIECE_WIDTH = 30;

/** 벽 높이 — Kenney 벽(1 × 1.29)을 조각 폭에 맞춘 배율(30/16 = 1.875) 그대로, 약 2.42. */
export const WALL_HEIGHT = 1.29 * (WALL_PIECE_WIDTH / TILE);

/** `+N팀` 판 가운데 높이 — 북쪽 벽 중간(문 위 끝 약 1.84보다 조금 아래, 사람 머리 높이). */
export const TEAM_PLAQUE_HEIGHT = 1.5;

/**
 * 캐릭터 키 — 모델마다 이 높이로 맞춘다. Kenney Mini Characters(GLB 키 0.72~0.78)에 가구 배율
 * 2.4를 그대로 곱하면 약 1.8인데, 머리가 큰 인형 비율이라 옆 책상·모니터를 덮었다(스크린숏).
 * 약 2.0배인 1.5 — 앉으면 의자 등받이가 어깨쯤, 머리가 모니터와 비슷한 크기.
 */
export const CHARACTER_HEIGHT = 1.5;

/**
 * 책상 의자 좌판 윗면 — Kenney `chair-desk` 좌판(GLB 0.19 받침 + 쿠션 가운데 0.139) × 배율.
 * 앉은 클립(`sit`)은 몸 기준점을 엉덩이 바로 아래로 내리므로 몸 기준 y = 좌판 높이다.
 */
export const DESK_SEAT_HEIGHT = (0.19 + 0.139) * FURNITURE_SCALE;

/** 소파 쿠션 윗면 — Kenney `lounge-sofa` 앉는 면(GLB 0.23) × 배율. */
export const SOFA_SEAT_HEIGHT = 0.23 * FURNITURE_SCALE;

/** 머리 위 점(선 자세) — 오버레이 투영 기준(Task 7). */
export const HEAD_HEIGHT_STANDING = CHARACTER_HEIGHT;

/**
 * 머리 위 점(책상에 앉은 자세). 앉은 클립은 몸을 모델 키의 약 0.2(GLB 0.15 / 0.75)만큼
 * 내린다. 소파는 `SOFA_SEAT_HEIGHT + (HEAD_HEIGHT_SEATED − DESK_SEAT_HEIGHT)`.
 */
export const HEAD_HEIGHT_SEATED = DESK_SEAT_HEIGHT + CHARACTER_HEIGHT * 0.8;
