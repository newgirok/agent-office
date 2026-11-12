/**
 * 캐릭터 틀과 공통 부품 — 설계 §3.2(부품 겹치기, 고정 틀 + 기준점).
 *
 * 모든 자세 프레임은 20×26 같은 틀이다. 몸 프레임에는 얼굴(표정)까지 그리고,
 * 머리카락(`hair.ts`)은 렌더러가 `HEAD_OFFSETS` 자리에 따로 겹친다.
 *
 * 앉은 자세: 틀 왼쪽 위 = `seat - CHARACTER_FOOT` → 틀 18번째 줄이 책상
 * 윗면 뒤 모서리(책상 y)다. 17번째 줄까지가 몸, 18번째 줄부터는 책상 위에
 * 올린 팔·손·서류만 그린다(책상에 가려질 다리는 아예 그리지 않음).
 * 선 자세·걷기: 25번째 줄이 발바닥.
 */

import type { Point } from "../../office-layout.ts";
import type { SpriteDef } from "../sprite.ts";
import { createGrid, stamp, toSprite } from "../office/pixel-grid.ts";

export const CHARACTER_WIDTH = 20;
export const CHARACTER_HEIGHT = 26;
export const CHARACTER_FOOT: Point = { x: 10, y: 25 };

/** 머리카락 부품 크기(`hair.ts`) — 얼굴보다 좌우 1칸 넓고 위로 3칸 높다. */
export const HAIR_WIDTH = 14;
export const HAIR_HEIGHT = 15;

/** 한 자세 — 프레임들과 프레임마다 머리카락을 겹칠 왼쪽 위. */
export interface PoseArt {
  readonly frames: readonly SpriteDef[];
  readonly heads: readonly Point[];
}

export type Layer = readonly [rows: readonly string[], x: number, y: number];

/** 아래 층부터 차례로 찍어 한 프레임을 만든다. */
export function compose(...layers: readonly Layer[]): SpriteDef {
  const grid = createGrid(CHARACTER_WIDTH, CHARACTER_HEIGHT);
  for (const [rows, x, y] of layers) stamp(grid, rows, x, y);
  return toSprite(grid);
}

/** 얼굴(12×10)을 (x, y)에 그렸을 때 머리카락을 겹칠 자리. */
export function hairAt(x: number, y: number): Point {
  return { x: x - 1, y: y - 3 };
}

export type Eyes =
  "open" | "down" | "closed" | "happy" | "up" | "left" | "right";
export type Mouth = "smile" | "open" | "flat";

const EYE_ROWS: Readonly<Record<Eyes, readonly [string, string]>> = {
  open: ["OKKOKKKKOKKO", "OKKOKKKKOKKO"],
  down: ["OKKKKKKKKKKO", "OKKOKKKKOKKO"],
  closed: ["OKKKKKKKKKKO", "OKOOKKKKOOKO"],
  happy: ["OKKOKKKKOKKO", "OKOKOKKOKOKO"],
  up: ["OKKKOKKKKOKO", "OKKKKKKKKKKO"],
  left: ["OKOKKKKOKKKO", "OKOKKKKOKKKO"],
  right: ["OKKKOKKKKOKO", "OKKKOKKKKOKO"],
};

const MOUTH_ROWS: Readonly<Record<Mouth, string>> = {
  smile: ".OKKKkkKKKO.",
  open: ".OKKKRRKKKO.",
  flat: ".OKKKOOKKKO.",
};

/** 앞모습 얼굴 12×10 — 윗부분은 머리카락이 덮는다. */
export function face(eyes: Eyes = "open", mouth: Mouth = "smile"): string[] {
  const [upper, lower] = EYE_ROWS[eyes];
  return [
    "..OOOOOOOO..",
    ".OKKKKKKKKO.",
    "OKKKKKKKKKKO",
    "OKKKKKKKKKKO",
    "OKKKKKKKKKKO",
    upper,
    lower,
    "OKcKKKKKKcKO",
    MOUTH_ROWS[mouth],
    "..OOOOOOOO..",
  ];
}

/** 뒷머리 바탕 12×10 — 뒷머리카락이 덮고 목덜미만 보인다. */
export const HEAD_BACK: readonly string[] = [
  "..OOOOOOOO..",
  ".OKKKKKKKKO.",
  ...Array.from({ length: 6 }, () => "OKKKKKKKKKKO"),
  ".OKKKKKKKKO.",
  "..OOOOOOOO..",
];

/** 선 몸통 20×5(16~20번째 줄). 팔은 따로. */
export const TORSO_STAND: readonly string[] = [
  "....OOSSSKKSSSOO....",
  "...OsSSSSSSSSSSsO...",
  "...OsSSSSSSSSSSsO...",
  "...OsSSSSSSSSSSsO...",
  "...OsSSSSSSSSSSsO...",
];

/** 뒤에서 본 선 몸통 — 옷깃 없음. */
export const TORSO_BACK: readonly string[] = [
  "....OOSSSSSSSSOO....",
  ...TORSO_STAND.slice(1),
];

/** 선 다리 20×5(21~25번째 줄). */
export const LEGS_STAND: readonly string[] = [
  "....OZZZZZZZZZZO....",
  "....OZZZZOOZZZZO....",
  "....OZZZZOOZZZZO....",
  "....OWWWWOOWWWWO....",
  ".....OOOO..OOOO.....",
];

/** 몸 옆으로 내린 팔 3×5 — 왼팔 (2, 17), 오른팔 (15, 17). */
export const ARM_SIDE: readonly string[] = ["OsO", "OsO", "OSO", "OKO", "OOO"];

/** 앉은 몸통 20×4(14~17번째 줄) — 책상 뒤 모서리 바로 위까지. */
export const TORSO_SIT: readonly string[] = [
  "...OOSSSSKKSSSSOO...",
  "...OsSSSSSSSSSSsO...",
  "...OsSSSSSSSSSSsO...",
  "...OsSSSSSSSSSSsO...",
];

/** 책상 위에 올린 손 4×4 — 소매 끝 + 손. */
export const HAND: readonly string[] = ["OsSO", "OKKO", "OKKO", ".OO."];

/**
 * 위로 든 팔 5칸 너비 — 손(3줄) + 소맷부리 + 소매(`sleeve`줄).
 * 손과 소매를 3칸으로 굵게 해 막대기처럼 보이지 않게 한다(첫 스크린숏 교훈).
 * `wave`면 손가락을 편다(손 흔들기 두 번째 프레임).
 */
export function armUp(sleeve: number, wave = false): string[] {
  return [
    wave ? "OKOKO" : ".OOO.",
    "OKKKO",
    "OKKKO",
    "OOOOO",
    ...Array.from({ length: sleeve }, () => "OSSsO"),
  ];
}
