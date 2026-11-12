/**
 * 자료실 — 책장 2개(책 배치만 다르게)와 서류함.
 */

import type { SpriteDef } from "../sprite.ts";
import {
  box,
  createGrid,
  fillRect,
  outlineRect,
  toSprite,
} from "./pixel-grid.ts";

const BOOK_COLORS = ["R", "N", "A", "E", "G", "c", "P", "V", "Z", "M"];
const BOOK_WIDTHS = [2, 3, 2, 2, 3];
const BOOK_SHORTER = [0, 2, 1, 3, 0, 1, 2];
/** 칸마다 [안쪽 윗줄 y, 안쪽 높이]. */
const COMPARTMENTS: readonly (readonly [number, number])[] = [
  [6, 11],
  [21, 11],
  [36, 7],
];

/** 30×46 — 칸 3개에 책을 `seed`에 따라 다르게 꽂는다. */
function shelf(seed: number): SpriteDef {
  const width = 30;
  const height = 46;
  const grid = createGrid(width, height);
  box(grid, 0, 0, width, height, "w");
  fillRect(grid, 1, 1, width - 2, 3, "L");
  fillRect(grid, 0, 4, width, 1, "O");

  let index = seed;
  for (const [top, depth] of COMPARTMENTS) {
    box(grid, 2, top - 1, width - 4, depth + 2, "W");
    let x = 3;
    while (x < width - 3) {
      if (index % 9 === 4) {
        x += 3; // 빈 자리
        index += 1;
        continue;
      }
      const bookWidth = BOOK_WIDTHS[index % BOOK_WIDTHS.length] ?? 2;
      if (x + bookWidth > width - 3) break;
      const bookHeight =
        depth - (BOOK_SHORTER[index % BOOK_SHORTER.length] ?? 0);
      const color = BOOK_COLORS[(index * 7 + seed) % BOOK_COLORS.length] ?? "R";
      const bookTop = top + depth - bookHeight;
      fillRect(grid, x, bookTop, bookWidth, bookHeight, color);
      fillRect(grid, x, bookTop + 2, bookWidth, 1, color === "P" ? "D" : "P");
      x += bookWidth;
      index += 1;
    }
  }
  fillRect(grid, 1, height - 2, width - 2, 1, "W");
  return toSprite(grid);
}

/** 18×30 — 서랍 3단 회색 서류함. */
function cabinet(): SpriteDef {
  const grid = createGrid(18, 30);
  box(grid, 0, 0, 18, 30, "T");
  fillRect(grid, 1, 1, 16, 2, "P");
  fillRect(grid, 0, 3, 18, 1, "O");
  for (let drawer = 0; drawer < 3; drawer += 1) {
    const y = 5 + drawer * 8;
    outlineRect(grid, 2, y, 14, 7, "Z");
    fillRect(grid, 6, y + 2, 6, 2, "X");
    fillRect(grid, 7, y + 2, 4, 1, "P");
  }
  return toSprite(grid);
}

export const SHELF_SPRITES: Readonly<Record<string, SpriteDef>> = {
  "shelf-a": shelf(1),
  "shelf-b": shelf(6),
  cabinet: cabinet(),
};
