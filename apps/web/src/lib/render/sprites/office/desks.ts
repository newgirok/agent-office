/**
 * 책상 자리 — 책상·의자·자판·머그잔·서류 더미.
 * 모니터는 상태에 따라 바뀌므로 `monitor-screens.ts`에 따로 있다.
 */

import type { SpriteDef } from "../sprite.ts";
import {
  box,
  createGrid,
  fillRect,
  rowsSprite,
  toSprite,
} from "./pixel-grid.ts";

/** 32×17 — 자작나무 윗면(10줄) + 나무 앞판, 오른쪽에 서랍. */
function desk(): SpriteDef {
  const grid = createGrid(32, 17);
  box(grid, 0, 0, 32, 10, "B");
  fillRect(grid, 1, 8, 30, 1, "L");
  box(grid, 1, 9, 30, 8, "w");
  fillRect(grid, 2, 15, 28, 1, "W");
  box(grid, 20, 10, 9, 5, "L");
  fillRect(grid, 23, 12, 3, 1, "W");
  return toSprite(grid);
}

/** 20×10 — 등받이를 뒤에서 본 사무용 의자. */
function chair(): SpriteDef {
  const grid = createGrid(20, 10);
  box(grid, 1, 0, 18, 10, "Z");
  fillRect(grid, 2, 1, 16, 1, "T");
  fillRect(grid, 2, 8, 16, 1, "X");
  fillRect(grid, 0, 0, 2, 1, ".");
  fillRect(grid, 18, 0, 2, 1, ".");
  return toSprite(grid);
}

/** 20×13 — 등받이 높은 리드 의자(구역 머리 자리). `chair`보다 등받이가 길다. */
function chairLead(): SpriteDef {
  const grid = createGrid(20, 13);
  box(grid, 1, 0, 18, 13, "Z");
  fillRect(grid, 2, 1, 16, 1, "T");
  fillRect(grid, 4, 2, 12, 1, "X");
  fillRect(grid, 2, 11, 16, 1, "X");
  fillRect(grid, 0, 0, 2, 1, ".");
  fillRect(grid, 18, 0, 2, 1, ".");
  return toSprite(grid);
}

const KEYBOARD = rowsSprite([
  "OOOOOOOOOOOOOO",
  "OPTPTPTPTPTPTO",
  "OTPTPTPTPTPTPO",
  "OOOOOOOOOOOOOO",
]);

const MUG = rowsSprite([
  ".OOOO...",
  "OWWWWOO.",
  "OccccO.O",
  "OccccOO.",
  ".OOOO...",
]);

const PAPERS = rowsSprite([
  "OOOOOOOOO",
  "OPTTTPPPO",
  "OPPPPPPPO",
  "OPTTTPPPO",
  "ODDDDDDDO",
  "OOOOOOOOO",
]);

export const DESK_SPRITES: Readonly<Record<string, SpriteDef>> = {
  desk: desk(),
  chair: chair(),
  "chair-lead": chairLead(),
  keyboard: KEYBOARD,
  mug: MUG,
  papers: PAPERS,
};
