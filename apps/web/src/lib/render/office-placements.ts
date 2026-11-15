/**
 * 그릴 가구 목록 — 설계 §3.4 좌표 표. 그리는 순서 = 뒤에서 앞. 모니터는
 * 상태마다 바뀌므로 여기 없다(`DESKS[].monitor`). 구역 넘침 `+N`은 그림
 * 없이 DOM 글자만이라 여기 없다.
 */

import {
  DESKS,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  TEAM_OVERFLOW,
  TILE,
  ZONE_SIGNS,
  type Point,
} from "./office-layout.ts";

/** 그릴 가구 — `sprite`는 `OFFICE_SPRITES` 이름, (x, y)는 왼쪽 위. */
export interface Placement {
  readonly sprite: string;
  readonly x: number;
  readonly y: number;
}

function place(sprite: string, x: number, y: number): Placement {
  return { sprite, x, y };
}

function tiled(
  sprite: string,
  top: number,
  bottom: number,
  stepX: number,
  stepY: number,
): Placement[] {
  const out: Placement[] = [];
  for (let y = top; y < bottom; y += stepY) {
    for (let x = 0; x < OFFICE_WIDTH; x += stepX) out.push(place(sprite, x, y));
  }
  return out;
}

/** 책상 왼쪽 위(32×17) — `seat`에서 되짚는다. */
function deskOrigin(seat: Point): Point {
  return { x: seat.x - 20, y: seat.y - 7 };
}

function deskSet(seat: Point, head: boolean): Placement[] {
  const origin = deskOrigin(seat);
  const chair = head
    ? place("chair-lead", origin.x + 10, origin.y - 10)
    : place("chair", origin.x + 10, origin.y - 7);
  return [
    chair,
    place("desk", origin.x, origin.y),
    place("keyboard", origin.x + 13, origin.y + 2),
  ];
}

/** 그리는 순서 = 뒤에서 앞. */
export const PLACEMENTS: readonly Placement[] = [
  ...tiled("floor", 2 * TILE, OFFICE_HEIGHT, 32, 16),
  ...tiled("wall", 0, 2 * TILE, TILE, 2 * TILE),
  // 자료실
  place("shelf-a", 2, 8),
  place("shelf-b", 34, 8),
  // 파쇄기·서류함
  place("shredder", 6, 106),
  place("cabinet", 6, 140),
  place("cabinet", 26, 140),
  place("papers", 30, 136),
  // 벽
  place("bulletin-board", 70, 8),
  place("window", 100, 4),
  place("window", 154, 4),
  place("clock", 138, 9),
  place("window", 236, 4),
  place("window", 284, 4),
  place("mailbox", 198, 8),
  place("team-overflow", TEAM_OVERFLOW.x, TEAM_OVERFLOW.y),
  place("door", 341, 2),
  place("doormat", 339, 33),
  // 책상 24개
  ...DESKS.flatMap((desk) => deskSet(desk.seat, desk.head)),
  // 팻말 4개
  ...ZONE_SIGNS.map((sign) => place("zone-sign", sign.x, sign.y)),
  // 회의실
  place("rug-meeting", 372, 50),
  place("whiteboard", 396, 4),
  place("meeting-table", 390, 74),
  place("chair-front", 396, 64),
  place("chair-front", 420, 64),
  place("chair", 394, 94),
  place("chair", 418, 94),
  // 휴게 공간
  place("rug-lounge", 370, 150),
  place("sofa", 384, 154),
  place("counter", 440, 162),
  place("coffee-machine", 445, 147),
  place("coffee-table", 392, 198),
  place("mug", 410, 198),
  // 화분
  place("plant", 40, 262),
  place("plant", 360, 262),
  place("plant", 452, 262),
];
