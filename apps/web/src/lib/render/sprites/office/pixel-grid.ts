/**
 * 가구 그림을 사각형 단위로 쌓아 만드는 작은 도우미 — 설계 §3.2
 * ("큰 가구·바닥·벽은 사각형 도우미로 만든다").
 *
 * 글자 격자에 사각형·상자·윤곽을 찍고 `SpriteDef`로 내보낸다.
 * 바탕은 Task 1의 `rectSprite`로 만든다.
 */

import type { SpriteDef } from "../sprite.ts";
import { rectSprite } from "../sprite.ts";

export const OUTLINE = "O";

export interface PixelGrid {
  readonly width: number;
  readonly height: number;
  readonly cells: string[][];
}

/** `fill`(기본 투명 `.`)로 채운 빈 격자. */
export function createGrid(
  width: number,
  height: number,
  fill = ".",
): PixelGrid {
  const base = rectSprite(width, height, fill);
  return { width, height, cells: base.rows.map((row) => Array.from(row)) };
}

/** 사각형을 채운다. 격자 밖은 잘라 낸다. */
export function fillRect(
  grid: PixelGrid,
  x: number,
  y: number,
  width: number,
  height: number,
  char: string,
): void {
  for (
    let row = Math.max(0, y);
    row < Math.min(grid.height, y + height);
    row += 1
  ) {
    const cells = grid.cells[row];
    if (cells === undefined) continue;
    for (
      let col = Math.max(0, x);
      col < Math.min(grid.width, x + width);
      col += 1
    ) {
      cells[col] = char;
    }
  }
}

/** 한 칸 두께 윤곽만 그린다. */
export function outlineRect(
  grid: PixelGrid,
  x: number,
  y: number,
  width: number,
  height: number,
  char: string,
): void {
  fillRect(grid, x, y, width, 1, char);
  fillRect(grid, x, y + height - 1, width, 1, char);
  fillRect(grid, x, y, 1, height, char);
  fillRect(grid, x + width - 1, y, 1, height, char);
}

/** 외곽선(`O`) 상자 — 안을 `fill`로 채운다. */
export function box(
  grid: PixelGrid,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
): void {
  fillRect(grid, x, y, width, height, OUTLINE);
  fillRect(grid, x + 1, y + 1, width - 2, height - 2, fill);
}

/** 손으로 친 글자 줄을 찍는다. `.`은 건너뛴다(밑그림 유지). */
export function stamp(
  grid: PixelGrid,
  rows: readonly string[],
  x: number,
  y: number,
): void {
  rows.forEach((row, dy) => {
    Array.from(row).forEach((char, dx) => {
      if (char !== ".") fillRect(grid, x + dx, y + dy, 1, 1, char);
    });
  });
}

export function toSprite(grid: PixelGrid): SpriteDef {
  return {
    width: grid.width,
    height: grid.height,
    rows: grid.cells.map((cells) => cells.join("")),
  };
}

/** 손으로 친 줄 배열을 그대로 `SpriteDef`로 감싼다(첫 줄 길이를 너비로). */
export function rowsSprite(rows: readonly string[]): SpriteDef {
  return { width: rows[0]?.length ?? 0, height: rows.length, rows };
}
