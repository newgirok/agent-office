/**
 * 트레이 아이콘 픽셀 그림 — 3단계 설계 §3.6. 직접 그린 글자 배열(`F`=채움, `.`=투명)을
 * RGBA로 굽는다. 2단계 web `sprite.ts` 형식을 트레이 아이콘만 쓰게 작게 다시 썼다(새
 * 의존성·렌더러 라이브러리 없음 — main 번들에 영향 없게). 상태마다 색뿐 아니라 모양도 다르다(색약 대비):
 * none은 빈 책상만, working은 책상 위 낮고 넓은 손(타이핑), waiting은 책상 위 가늘고 긴
 * 든 손, error는 책상 없이 ×.
 */

import type { TrayState } from "./tray-state.ts";

const EMPTY = "................";
const DESK_TOP = "..FFFFFFFFFFFF..";
const DESK_LEG = "...FF......FF...";
const HAND_ROW = "......FFFF......";
const ARM_ROW = ".......FF.......";

const DESK_ROWS = [DESK_TOP, DESK_TOP, DESK_LEG, DESK_LEG, DESK_LEG];

function repeat(row: string, count: number): string[] {
  return Array<string>(count).fill(row);
}

const NONE_ROWS: readonly string[] = [
  ...repeat(EMPTY, 9),
  ...DESK_ROWS,
  ...repeat(EMPTY, 2),
];

const WORKING_ROWS: readonly string[] = [
  ...repeat(EMPTY, 7),
  HAND_ROW,
  HAND_ROW,
  ...DESK_ROWS,
  ...repeat(EMPTY, 2),
];

const WAITING_ROWS: readonly string[] = [
  EMPTY,
  ...repeat(ARM_ROW, 8),
  ...DESK_ROWS,
  ...repeat(EMPTY, 2),
];

const ERROR_ROWS: readonly string[] = [
  "FF............FF",
  ".FF..........FF.",
  "..FF........FF..",
  "...FF......FF...",
  "....FF....FF....",
  ".....FF..FF.....",
  HAND_ROW,
  ARM_ROW,
  HAND_ROW,
  ".....FF..FF.....",
  "....FF....FF....",
  "...FF......FF...",
  "..FF........FF..",
  ".FF..........FF.",
  "FF............FF",
  "F..............F",
];

const BASE_ROWS: Readonly<Record<TrayState, readonly string[]>> = {
  none: NONE_ROWS,
  working: WORKING_ROWS,
  waiting: WAITING_ROWS,
  error: ERROR_ROWS,
};

/** 화면과 같은 노랑(#ffd23f)은 기다림 전용 — 다른 상태와 혼동하지 않게. */
const COLORS: Readonly<Record<TrayState, string>> = {
  none: "#9a9a9a",
  working: "#43a047",
  waiting: "#ffd23f",
  error: "#e53935",
};

function hexToRgb(hex: string): readonly [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

/** 각 글자를 `factor`배로 — 16px 그림을 그대로 키워 32px을 만든다(같은 실루엣). */
function scaleRows(rows: readonly string[], factor: number): string[] {
  const widened = rows.map((row) =>
    Array.from(row)
      .flatMap((char) => Array<string>(factor).fill(char))
      .join(""),
  );
  return widened.flatMap((row) => Array<string>(factor).fill(row));
}

function rowsToRgba(rows: readonly string[], hex: string): Uint8ClampedArray {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const [r, g, b] = hexToRgb(hex);
  const data = new Uint8ClampedArray(width * height * 4);
  let offset = 0;
  for (const row of rows) {
    for (const char of row) {
      if (char === "F") {
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = 255;
      }
      offset += 4;
    }
  }
  return data;
}

export function trayIconRgba(
  state: TrayState,
  size: 16 | 32,
): { width: number; height: number; data: Uint8ClampedArray } {
  const base = BASE_ROWS[state];
  const rows = size === 16 ? base : scaleRows(base, size / 16);
  return { width: size, height: size, data: rowsToRgba(rows, COLORS[state]) };
}
