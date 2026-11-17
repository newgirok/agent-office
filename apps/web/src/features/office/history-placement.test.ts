import { expect, it } from "vitest";
import {
  HISTORY_PANEL_MAX_WIDTH,
  placeHistoryPanel,
} from "./history-placement.ts";

const PANEL = { width: 200, height: 100 };
const AREA = { width: 960, height: 576 };

it("오른쪽에 자리가 있으면 at.x + 16", () => {
  const at = { x: 100, y: 100 };
  expect(placeHistoryPanel(at, PANEL, AREA)).toEqual({ x: 116, y: 92 });
});

it("오른쪽이 넘치면 왼쪽(at.x − 16 − width)", () => {
  // 오른쪽에 놓으면(916) 폭 200을 더해 1116 > 960 − 8(여백) — 넘친다.
  const at = { x: 900, y: 100 };
  expect(placeHistoryPanel(at, PANEL, AREA)).toEqual({ x: 684, y: 92 });
});

it("오른쪽·왼쪽 둘 다 없으면 영역 안으로 밀린다", () => {
  const narrowArea = { width: 220, height: 576 };
  const at = { x: 100, y: 100 };
  // 오른쪽(116)도, 왼쪽(100 − 16 − 200 = −116)도 영역(220) 안에 안 든다 — 8px 여백으로 민다.
  expect(placeHistoryPanel(at, PANEL, narrowArea)).toEqual({ x: 8, y: 92 });
});

it("아래로 넘치면 위로 밀린다", () => {
  const at = { x: 100, y: 550 };
  // y 후보 = 550 − 8 = 542, 패널 높이 100 더하면 642 > 576 − 8 — 넘친다.
  expect(placeHistoryPanel(at, PANEL, AREA)).toEqual({ x: 116, y: 468 });
});

it("위로 넘치면 영역 위쪽 여백으로 민다", () => {
  const at = { x: 100, y: 2 };
  expect(placeHistoryPanel(at, PANEL, AREA)).toEqual({ x: 116, y: 8 });
});

it("영역이 패널(+여백)보다 작으면 (8, 8)", () => {
  const tinyArea = { width: 100, height: 50 };
  expect(placeHistoryPanel({ x: 10, y: 10 }, PANEL, tinyArea)).toEqual({
    x: 8,
    y: 8,
  });
});

it("HISTORY_PANEL_MAX_WIDTH는 288", () => {
  expect(HISTORY_PANEL_MAX_WIDTH).toBe(288);
});
