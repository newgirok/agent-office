/**
 * 휴게 공간 — 소파·낮은 탁자·화분·조리대·커피 머신.
 * 커피 머신은 위에 원두통, 아래에 컵과 받침을 두어 TV처럼 보이지 않게
 * 했다(시험판 교훈).
 */

import type { SpriteDef } from "../sprite.ts";
import {
  box,
  createGrid,
  fillRect,
  outlineRect,
  rowsSprite,
  toSprite,
} from "./pixel-grid.ts";

/** 44×24 — 등받이·앉는 면·팔걸이 둘, 왼쪽에 쿠션. */
function sofa(): SpriteDef {
  const grid = createGrid(44, 24);
  box(grid, 4, 0, 36, 13, "c");
  fillRect(grid, 5, 9, 34, 3, "R");
  fillRect(grid, 21, 1, 2, 9, "R");
  fillRect(grid, 5, 1, 16, 1, "A");
  fillRect(grid, 23, 1, 16, 1, "A");
  box(grid, 4, 11, 36, 9, "c");
  fillRect(grid, 5, 15, 34, 4, "R");
  fillRect(grid, 21, 12, 2, 3, "R");
  for (const armX of [0, 37]) {
    box(grid, armX, 6, 7, 16, "c");
    fillRect(grid, armX + 1, 7, 5, 1, "A");
    fillRect(grid, armX + 1, 14, 5, 7, "R");
  }
  fillRect(grid, 2, 22, 3, 2, "O");
  fillRect(grid, 39, 22, 3, 2, "O");
  box(grid, 8, 4, 9, 8, "A");
  fillRect(grid, 9, 9, 7, 2, "D");
  return toSprite(grid);
}

/** 28×13 — 낮은 탁자, 위에 잡지 한 권. */
function coffeeTable(): SpriteDef {
  const grid = createGrid(28, 13);
  box(grid, 0, 0, 28, 8, "B");
  fillRect(grid, 1, 6, 26, 1, "L");
  box(grid, 1, 7, 26, 3, "w");
  box(grid, 2, 9, 3, 4, "W");
  box(grid, 23, 9, 3, 4, "W");
  fillRect(grid, 5, 2, 8, 3, "N");
  fillRect(grid, 6, 3, 6, 1, "P");
  return toSprite(grid);
}

/** 24×20 — 돌 상판 + 나무 문 두 짝. */
function counter(): SpriteDef {
  const grid = createGrid(24, 20);
  box(grid, 0, 0, 24, 6, "T");
  fillRect(grid, 1, 1, 22, 1, "P");
  box(grid, 0, 5, 24, 15, "L");
  outlineRect(grid, 2, 7, 9, 11, "w");
  outlineRect(grid, 13, 7, 9, 11, "w");
  fillRect(grid, 9, 12, 1, 2, "A");
  fillRect(grid, 14, 12, 1, 2, "A");
  fillRect(grid, 1, 18, 22, 1, "W");
  return toSprite(grid);
}

const PLANT = rowsSprite([
  "......OO........",
  ".....OGGO..OO...",
  "..OO.OGVO.OGGO..",
  ".OGGOOGVVOOGVO..",
  ".OGVVOGVVOGVVO..",
  "..OGVVGVVGVVO...",
  "OO.OGVVGVVVO.OO.",
  "OGGOOGVVVVOOGGO.",
  ".OGVVOGVVGOGVVO.",
  "..OGVVGVVGVVVO..",
  "...OOVVVVVVOO...",
  ".....OVVVVO.....",
  "......OVVO......",
  "...OOOOOOOOOO...",
  "...OccccccccO...",
  "...OOOOOOOOOO...",
  "....ORRRRRRO....",
  "....ORRRRRRO....",
  "....ORRRRRRO....",
  "....ORRRRRRO....",
  ".....ORRRRO.....",
  ".....OOOOOO.....",
]);

const COFFEE_MACHINE = rowsSprite([
  "....OOOOOO....",
  "...OYWwWwYO...",
  "...OYwWwWYO...",
  "..OOOOOOOOOO..",
  ".OTTTTTTTTTTO.",
  ".OTZZZZZZZZTO.",
  ".OTZAZRZZZZTO.",
  ".OTZZZZZZZZTO.",
  ".OTTTTXXTTTTO.",
  ".OTOOOXXOOOTO.",
  ".OTOXXXXXXOTO.",
  ".OTOXOWWOXOTO.",
  ".OTOXOPPOXOTO.",
  ".OTOZZZZZZOTO.",
  ".OTTTTTTTTTTO.",
  ".OOOOOOOOOOOO.",
]);

export const LOUNGE_SPRITES: Readonly<Record<string, SpriteDef>> = {
  sofa: sofa(),
  "coffee-table": coffeeTable(),
  counter: counter(),
  plant: PLANT,
  "coffee-machine": COFFEE_MACHINE,
};
