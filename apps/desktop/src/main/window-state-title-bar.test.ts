/**
 * 저장 파일의 제목 표시줄 표시(`titleBar`)와 저장 판(`version`) — 4단계 Task 12 · 5단계 Task 4.
 * `version`이 없는 이전 저장값은 `legacy: true`(높이에 띠 32를 더해 같은 사무실 영역으로
 * 복원), `version: 2`는 `legacy: false`.
 */

import { describe, expect, it } from "vitest";
import {
  TITLE_BAR_HEIGHT,
  WINDOW_STATE_VERSION,
  parseWindowState,
  windowStateFile,
  type WindowState,
} from "./window-state.ts";

const OLD = { x: 200, y: 100, width: 640, height: 384, alwaysOnTop: true };

describe("저장값의 제목 표시줄 높이·판(version)", () => {
  it("띠 높이는 32(CSS px = DIP), 저장 판은 2", () => {
    expect(TITLE_BAR_HEIGHT).toBe(32);
    expect(WINDOW_STATE_VERSION).toBe(2);
  });

  it("titleBar가 없는 이전 저장값 640×384 → 640×416, x·y 그대로, legacy: true", () => {
    expect(parseWindowState(OLD)).toEqual({
      ...OLD,
      height: 416,
      legacy: true,
    });
  });

  it("titleBar: 32, version: 2인 저장값은 legacy: false로 그대로", () => {
    expect(parseWindowState({ ...OLD, titleBar: 32, version: 2 })).toEqual({
      ...OLD,
      legacy: false,
    });
  });

  it("titleBar가 다른 높이면 그만큼 빼고 지금 띠 높이를 더한다", () => {
    expect(parseWindowState({ ...OLD, titleBar: 28, version: 2 })).toEqual({
      ...OLD,
      height: 388,
      legacy: false,
    });
  });

  it("titleBar 모양이 틀리면 null", () => {
    for (const titleBar of ["32", -1, 1.5, null, 384, 400]) {
      expect(parseWindowState({ ...OLD, titleBar, version: 2 })).toBeNull();
    }
  });

  it("version이 정수가 아니거나 2가 아니면 null", () => {
    for (const version of ["2", 1.5, 1, 3, null]) {
      expect(parseWindowState({ ...OLD, version })).toBeNull();
    }
  });

  it("windowStateFile은 titleBar·version을 붙이고, 다시 읽으면 legacy: false로 같은 값", () => {
    const state: WindowState = { ...OLD, height: 416 };
    const file = windowStateFile(state);
    expect(file).toEqual({
      ...state,
      titleBar: TITLE_BAR_HEIGHT,
      version: WINDOW_STATE_VERSION,
    });
    expect(parseWindowState(file)).toEqual({ ...state, legacy: false });
  });
});
