/**
 * 벽과 구석의 소품 — 창문·시계·화이트보드·게시판·문·우편함·파쇄기.
 */

import type { SpriteDef } from "../sprite.ts";
import {
  box,
  createGrid,
  fillRect,
  outlineRect,
  rowsSprite,
  stamp,
  toSprite,
} from "./pixel-grid.ts";

/** 32×24 — 나무 틀 창문 두 짝, 하늘·구름·언덕. */
function windowPane(): SpriteDef {
  const grid = createGrid(32, 24, "O");
  fillRect(grid, 1, 1, 30, 22, "L");
  fillRect(grid, 1, 21, 30, 1, "w");
  for (const paneX of [3, 17]) {
    box(grid, paneX - 1, 2, 14, 19, "Y");
    fillRect(grid, paneX, 12, 12, 1, "M");
    fillRect(grid, paneX, 13, 12, 7, "G");
    fillRect(grid, paneX, 16, 12, 4, "V");
  }
  stamp(grid, [".PPP", "PPPPP"], 5, 4);
  stamp(grid, ["..PP", "PPPPP"], 21, 6);
  stamp(grid, [".V..", "VVV.V", "VVVVV"], 7, 11);
  stamp(grid, ["...V.", "..VVV", "VVVVV"], 24, 11);
  return toSprite(grid);
}

const CLOCK = rowsSprite([
  "...OOOOO...",
  ".OOPPPPPOO.",
  ".OPPPOPPPO.",
  "OPPPPOPPPPO",
  "OPPPPOPPPPO",
  "OPPPPOOOPPO",
  "OPPPPPPPPPO",
  "OPPPPPPPPPO",
  ".OPPPPPPPO.",
  ".OOPPPPPOO.",
  "...OOOOO...",
]);

/** 38×22 — 글줄·그래프·포스트잇이 있는 화이트보드와 펜 받침. */
function whiteboard(): SpriteDef {
  const grid = createGrid(38, 22);
  box(grid, 0, 0, 38, 19, "T");
  fillRect(grid, 2, 2, 34, 15, "P");
  fillRect(grid, 4, 4, 14, 1, "E");
  fillRect(grid, 4, 7, 10, 1, "E");
  fillRect(grid, 4, 10, 12, 1, "E");
  stamp(grid, ["......cccc", "...ccc....", "ccc......."], 5, 11);
  outlineRect(grid, 21, 4, 6, 5, "N");
  outlineRect(grid, 28, 9, 6, 5, "N");
  fillRect(grid, 26, 6, 2, 1, "N");
  fillRect(grid, 27, 7, 1, 2, "N");
  fillRect(grid, 22, 11, 5, 5, "A");
  fillRect(grid, 23, 12, 3, 1, "R");
  box(grid, 3, 18, 32, 3, "Z");
  fillRect(grid, 8, 18, 4, 1, "R");
  fillRect(grid, 13, 18, 4, 1, "E");
  return toSprite(grid);
}

/** 22×16 — 코르크 게시판, 압정 꽂은 쪽지들. */
function bulletinBoard(): SpriteDef {
  const grid = createGrid(22, 16);
  box(grid, 0, 0, 22, 16, "L");
  outlineRect(grid, 1, 1, 20, 14, "w");
  fillRect(grid, 3, 3, 5, 5, "P");
  fillRect(grid, 4, 5, 3, 1, "T");
  fillRect(grid, 10, 2, 4, 4, "A");
  fillRect(grid, 15, 4, 4, 6, "M");
  fillRect(grid, 16, 6, 2, 1, "E");
  fillRect(grid, 6, 9, 6, 4, "P");
  fillRect(grid, 7, 11, 4, 1, "T");
  for (const [pinX, pinY] of [
    [5, 3],
    [11, 2],
    [16, 4],
    [8, 9],
  ] as const) {
    fillRect(grid, pinX, pinY, 1, 1, "R");
  }
  return toSprite(grid);
}

/** 18×30 — 틸색 문, 위아래 판넬, 손잡이. 벽 높이(32)에 맞춘다. */
function door(): SpriteDef {
  const grid = createGrid(18, 30);
  box(grid, 0, 0, 18, 30, "w");
  box(grid, 2, 2, 14, 28, "E");
  outlineRect(grid, 4, 4, 10, 9, "V");
  outlineRect(grid, 4, 16, 10, 11, "V");
  fillRect(grid, 5, 5, 8, 1, "M");
  fillRect(grid, 5, 17, 8, 1, "M");
  fillRect(grid, 12, 14, 2, 2, "A");
  return toSprite(grid);
}

/** 24×16 — 벽에 붙은 우편 칸 6개(편지·소포가 든 칸, 빈 칸). */
function mailbox(): SpriteDef {
  const grid = createGrid(24, 16, "O");
  fillRect(grid, 1, 1, 22, 13, "L");
  fillRect(grid, 1, 14, 22, 1, "w");
  const cubbies: readonly (readonly string[])[] = [
    ["WWWWWW", "WPPPPW", "WPPPPW"],
    ["WPPWWW", "WPPPPW", "WPPPPW"],
    ["WWWWWW", "WWccWW", "WccccW"],
    ["WWWWWW", "WWWWWW", "WWWWWW"],
    ["WWWWWW", "WPPPPW", "WPRPPW"],
    ["WWWWWW", "WAAWWW", "WAAAAW"],
  ];
  cubbies.forEach((rows, index) => {
    const x = 2 + (index % 3) * 7;
    const y = 3 + Math.floor(index / 3) * 6;
    fillRect(grid, x, y, 6, 1, "O");
    stamp(grid, rows, x, y + 1);
  });
  return toSprite(grid);
}

const SHREDDER = rowsSprite([
  "..OOOOOOOOOO..",
  ".OTTTTTTTTTTO.",
  ".OTXXXXXXXXTO.",
  ".OTTTTTTTTTTO.",
  "OOOOOOOOOOOOOO",
  "OZZZZZZZZZZZZO",
  "OZZZZZZZZZZRZO",
  "OZZZZZZZZZZZZO",
  "OOOOOOOOOOOOOO",
  "OXPXXPXXPXXPXO",
  "OXPXPXXPXPXPXO",
  "OXPPPXPPXPPPXO",
  "OXXXXXXXXXXXXO",
  "OZZZZZZZZZZZZO",
  "OOOOOOOOOOOOOO",
  ".OO........OO.",
]);

export const MISC_SPRITES: Readonly<Record<string, SpriteDef>> = {
  window: windowPane(),
  clock: CLOCK,
  whiteboard: whiteboard(),
  "bulletin-board": bulletinBoard(),
  door: door(),
  mailbox: mailbox(),
  shredder: SHREDDER,
};
