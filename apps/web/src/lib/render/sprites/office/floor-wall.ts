/**
 * 바닥·벽·깔개. 바닥은 길쭉한 널빤지에 대비를 낮게(시험판 교훈 — 캐릭터가
 * 묻히지 않게). 벽은 타일 두 줄(32px) 높이.
 */

import type { SpriteDef } from "../sprite.ts";
import { createGrid, fillRect, outlineRect, toSprite } from "./pixel-grid.ts";

/** 32×16 — 널빤지 4장(각 4px), 이음매 위치를 엇갈리게. */
function floor(): SpriteDef {
  const grid = createGrid(32, 16, "L");
  const seams = [20, 7, 27, 13];
  seams.forEach((seamX, plank) => {
    fillRect(grid, 0, plank * 4 + 3, 32, 1, "F");
    fillRect(grid, seamX, plank * 4, 1, 3, "F");
  });
  // 나뭇결 몇 점
  fillRect(grid, 3, 1, 3, 1, "F");
  fillRect(grid, 24, 5, 4, 1, "F");
  fillRect(grid, 10, 9, 3, 1, "F");
  fillRect(grid, 18, 13, 3, 1, "F");
  return toSprite(grid);
}

/** 16×32 — 위 몰딩, 크림 벽지(세로 줄), 초록 징두리, 걸레받이. */
function wall(): SpriteDef {
  const grid = createGrid(16, 32, "C");
  fillRect(grid, 0, 0, 16, 2, "X");
  fillRect(grid, 0, 2, 16, 1, "W");
  fillRect(grid, 7, 3, 1, 15, "D");
  fillRect(grid, 15, 3, 1, 15, "D");
  fillRect(grid, 0, 18, 16, 1, "w");
  fillRect(grid, 0, 19, 16, 1, "W");
  fillRect(grid, 0, 20, 16, 8, "G");
  fillRect(grid, 0, 20, 16, 1, "M");
  fillRect(grid, 0, 21, 1, 7, "V");
  fillRect(grid, 0, 28, 16, 1, "w");
  fillRect(grid, 0, 29, 16, 2, "W");
  fillRect(grid, 0, 31, 16, 1, "O");
  return toSprite(grid);
}

/** 테두리 `edge`, 안 `fill`, 안쪽에 `line` 한 줄 무늬가 있는 깔개. */
function rug(
  width: number,
  height: number,
  edge: string,
  fill: string,
  line: string,
): SpriteDef {
  const grid = createGrid(width, height, edge);
  fillRect(grid, 2, 2, width - 4, height - 4, fill);
  if (width > 10 && height > 10) {
    outlineRect(grid, 4, 4, width - 8, height - 8, line);
  }
  return toSprite(grid);
}

export const FLOOR_WALL_SPRITES: Readonly<Record<string, SpriteDef>> = {
  floor: floor(),
  wall: wall(),
  "rug-meeting": rug(88, 62, "R", "D", "c"),
  "rug-lounge": rug(92, 70, "V", "G", "M"),
  doormat: rug(22, 6, "R", "c", "R"),
};
