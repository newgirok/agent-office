/**
 * 팀 구역 팻말·넘침 판 — 설계 §3.4. 가운데는 비워 두고 렌더러가 그 위에
 * DOM 글자(팀 이름·`+N팀`)를 올린다.
 */

import type { SpriteDef } from "../sprite.ts";
import { box, createGrid, fillRect, toSprite } from "./pixel-grid.ts";

/** 64×10 — 나무 틀 팻말, 가운데는 글자 들어갈 빈 크림 판. */
function zoneSign(): SpriteDef {
  const grid = createGrid(64, 10);
  box(grid, 0, 0, 64, 10, "W");
  fillRect(grid, 2, 2, 60, 6, "C");
  fillRect(grid, 4, 4, 2, 2, "O");
  fillRect(grid, 58, 4, 2, 2, "O");
  return toSprite(grid);
}

/** 22×12 — 벽에 거는 작은 판, `+N팀` 글자가 들어갈 빈 크림 판. */
function teamOverflow(): SpriteDef {
  const grid = createGrid(22, 12);
  box(grid, 0, 0, 22, 12, "W");
  fillRect(grid, 2, 2, 18, 8, "C");
  return toSprite(grid);
}

export const TEAM_SIGN_SPRITES: Readonly<Record<string, SpriteDef>> = {
  "zone-sign": zoneSign(),
  "team-overflow": teamOverflow(),
};
