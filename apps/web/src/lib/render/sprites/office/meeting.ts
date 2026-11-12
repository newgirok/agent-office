/**
 * 회의실 — 긴 테이블과 테이블 앞쪽 의자(앉는 면이 보이는 의자).
 * 테이블 뒤쪽 의자는 책상 의자(`chair`)를 같이 쓴다.
 */

import type { SpriteDef } from "../sprite.ts";
import { box, createGrid, fillRect, toSprite } from "./pixel-grid.ts";

/** 52×24 — 자작나무 윗면 + 앞판 + 다리 둘. */
function meetingTable(): SpriteDef {
  const grid = createGrid(52, 24);
  box(grid, 0, 0, 52, 15, "B");
  fillRect(grid, 1, 13, 50, 1, "L");
  box(grid, 2, 14, 48, 5, "w");
  box(grid, 3, 18, 4, 6, "W");
  box(grid, 45, 18, 4, 6, "W");
  return toSprite(grid);
}

/** 16×12 — 앞에서 본 의자: 낮은 등받이 + 앉는 면 + 다리. */
function chairFront(): SpriteDef {
  const grid = createGrid(16, 12);
  box(grid, 1, 0, 14, 5, "Z");
  fillRect(grid, 2, 1, 12, 1, "T");
  box(grid, 0, 4, 16, 5, "Z");
  fillRect(grid, 1, 5, 14, 1, "T");
  fillRect(grid, 2, 9, 2, 3, "O");
  fillRect(grid, 12, 9, 2, 3, "O");
  return toSprite(grid);
}

export const MEETING_SPRITES: Readonly<Record<string, SpriteDef>> = {
  "meeting-table": meetingTable(),
  "chair-front": chairFront(),
};
