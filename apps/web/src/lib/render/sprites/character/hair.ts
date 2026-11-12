/**
 * 머리카락 부품 14×15 — 몸 프레임 위 `HEAD_OFFSETS` 자리에 겹친다.
 *
 * 시험판 교훈: 머리 하나로는 "색만 다른 같은 사람"이라 실루엣이 다른 4종을
 * 둔다 — 0 짧은 옆가르마, 1 어깨까지 긴 생머리, 2 올림머리(정수리 똥머리),
 * 3 곱슬(울퉁불퉁한 윤곽). `.`은 투명이라 얼굴이 비친다.
 * 줄 h ↔ 얼굴 줄 h−3, 칸 c ↔ 얼굴 칸 c−1.
 */

import type { SpriteDef } from "../sprite.ts";
import { rowsSprite } from "../office/pixel-grid.ts";

const EMPTY = "..............";

function pad(rows: readonly string[]): SpriteDef {
  return rowsSprite([
    ...rows,
    ...Array.from({ length: 15 - rows.length }, () => EMPTY),
  ]);
}

const SHORT = pad([
  EMPTY,
  "....OOOOOO....",
  "..OOHHHHHHOO..",
  ".OHHHHHHHHHHO.",
  "OHHHHHHHHHHHHO",
  "OHHHHHHHhHHHHO",
  "OHh.....hHHHhO",
  "OH.......hHhHO",
  "OhO........OhO",
]);

const LONG = pad([
  EMPTY,
  "....OOOOOO....",
  "..OOHHHHHHOO..",
  ".OHHHHhhHHHHO.",
  "OHHHHHhhHHHHHO",
  "OHHHHh..hHHHHO",
  "OHHHh....hHHHO",
  "OHHh......hHHO",
  "OHh........hHO",
  "OHh........hHO",
  "OHh........hHO",
  "OHhO......OhHO",
  "OHhO......OhHO",
  "OhhO......OhhO",
  ".OO........OO.",
]);

const BUN = pad([
  ".....OOOO.....",
  "....OHHHhO....",
  "...OOhhhhOO...",
  ".OOHHHHHHHHOO.",
  "OHHHHHHHHHHHHO",
  "OHHHHHHHHHHHHO",
  "OHh........hHO",
  "OhO........OhO",
]);

const CURLY = pad([
  "...OO.OO.OO...",
  "..OHHOHHOHHO..",
  ".OHHHHHHHHHHO.",
  "OHHhHHHHHhHHHO",
  "OHHHHHHhHHHHHO",
  "OHhHHHHHHHhHHO",
  "OHHh.h..h.hHHO",
  "OHh........hHO",
  "OHh........hHO",
  "OHh........hHO",
  "OHHO......OHHO",
  ".OO........OO.",
]);

export const HAIR_STYLES: readonly SpriteDef[] = [SHORT, LONG, BUN, CURLY];

/** 뒷머리 공통 몸통(정수리~뒤통수). */
const CROWN: readonly string[] = [
  "OHHHHHHHHHHHHO",
  "OHHHHHhHHHHHHO",
  "OHHHHHHHHHhHHO",
  "OHHHHHHHHHHHHO",
  "OHhHHHHHHHHhHO",
];

const NAPE: readonly string[] = ["OhhhhhhhhhhhhO", ".OhhhhhhhhhhO."];

const SHORT_BACK = pad([
  EMPTY,
  "....OOOOOO....",
  "..OOHHHHHHOO..",
  ".OHHHHHHHHHHO.",
  ...CROWN,
  ...NAPE,
]);

const LONG_BACK = pad([
  EMPTY,
  "....OOOOOO....",
  "..OOHHHHHHOO..",
  ".OHHHHHHHHHHO.",
  ...CROWN,
  "OHHHHHHHHHHHHO",
  "OHHHHHhHHHHHHO",
  "OHhHHHHHHHHhHO",
  "OHhHHHHHHHHhHO",
  "OhhhhhhhhhhhhO",
  ".OOOOOOOOOOOO.",
]);

const BUN_BACK = pad([
  ".....OOOO.....",
  "....OHHHhO....",
  "...OOhhhhOO...",
  ".OOHHHHHHHHOO.",
  ...CROWN,
  ...NAPE,
]);

const CURLY_BACK = pad([
  "...OO.OO.OO...",
  "..OHHOHHOHHO..",
  ".OHHHHHHHHHHO.",
  ...CROWN,
  "OHHhHHHHHhHHHO",
  "OhhhhhhhhhhhhO",
  ".OhO.OhhO.OhO.",
]);

export const HAIR_STYLES_BACK: readonly SpriteDef[] = [
  SHORT_BACK,
  LONG_BACK,
  BUN_BACK,
  CURLY_BACK,
];
