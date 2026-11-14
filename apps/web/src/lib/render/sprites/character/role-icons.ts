/**
 * 역할 아이콘 8종 — 설계 §3.2. 구역 안 이름표 옆에 쓰는 7×7 그림이다.
 * 색이 아니라 모양으로 구분한다. 왕관도 금색이 아니라 크림·차콜로 그린다
 * (기다림 노랑 `J`와 헷갈리면 안 된다 — 상태색 `J`·`R`·`G`·`V`는 쓰지 않는다).
 */

import type { SpriteDef } from "../sprite.ts";
import { rowsSprite } from "../office/pixel-grid.ts";

export type RoleIcon =
  | "crown"
  | "hammer"
  | "glasses"
  | "shield"
  | "compass"
  | "set-square"
  | "book"
  | "ring";

/** 리드 — 왕관(톱니 세 개 윗선), 크림 `C`·차콜 `X`. */
const CROWN = rowsSprite([
  ".O.O.O.",
  "OXOXOXO",
  "OCCCCCO",
  "OCXCXCO",
  "OCCCCCO",
  "OOOOOOO",
  ".......",
]);

/** 구현 — 망치(T자): 넓은 금속 머리, 가는 나무 손잡이. */
const HAMMER = rowsSprite([
  ".OOOOO.",
  ".OZZZO.",
  ".OZZZO.",
  "..OWO..",
  "..OWO..",
  "..OwO..",
  "..OOO..",
]);

/** 리뷰 — 안경(동그라미 두 개 + 가운데 다리). */
const GLASSES = rowsSprite([
  "OOO.OOO",
  "OTO.OTO",
  "OTOOOTO",
  "OTO.OTO",
  "OOO.OOO",
  ".......",
  ".......",
]);

/** 보안 — 방패(아래가 뾰족함). */
const SHIELD = rowsSprite([
  ".OOOOO.",
  "OZZZZZO",
  "OZEEEZO",
  "OZEEEZO",
  ".OZZZO.",
  "..OZO..",
  "...O...",
]);

/** 탐색 — 나침반(동그라미 + 대각선 바늘). */
const COMPASS = rowsSprite([
  ".OOOOO.",
  "OTTTTXO",
  "OTTTXTO",
  "OTTXTTO",
  "OTXTTTO",
  "OXTTTTO",
  ".OOOOO.",
]);

/** 설계 — 삼각자(직각삼각형, 빗변이 왼쪽 위에서 오른쪽 아래로). */
const SET_SQUARE = rowsSprite([
  "O......",
  "OO.....",
  "ODO....",
  "ODDO...",
  "ODDDO..",
  "ODDDDO.",
  "OOOOOOO",
]);

/** 문서 — 펼친 책(가운데 접힌 네모). */
const BOOK = rowsSprite([
  "OOOOOOO",
  "OPPOPPO",
  "OPPOPPO",
  "OPPOPPO",
  "OPPOPPO",
  "OPPOPPO",
  "OOOOOOO",
]);

/** 그 밖 — 빈 동그라미 하나(원래 이름 글자를 옆에 붙인다). */
const RING = rowsSprite([
  ".OOOOO.",
  "OO...OO",
  "O.....O",
  "O.....O",
  "O.....O",
  "OO...OO",
  ".OOOOO.",
]);

export const ROLE_ICON_SPRITES: Readonly<Record<RoleIcon, SpriteDef>> = {
  crown: CROWN,
  hammer: HAMMER,
  glasses: GLASSES,
  shield: SHIELD,
  compass: COMPASS,
  "set-square": SET_SQUARE,
  book: BOOK,
  ring: RING,
};
