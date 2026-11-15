/**
 * 저장 파일의 제목 표시줄 표시(`titleBar`) — 4단계 Task 12. 그 전 저장값(띠 없음, 창 =
 * 사무실)은 높이에 띠 32를 더해 같은 사무실 영역으로 복원한다.
 */

import { describe, expect, it } from "vitest";
import {
  TITLE_BAR_HEIGHT,
  parseWindowState,
  windowStateFile,
  type WindowState,
} from "./window-state.ts";

const OLD = { x: 200, y: 100, width: 640, height: 384, alwaysOnTop: true };

describe("저장값의 제목 표시줄 높이", () => {
  it("띠 높이는 32(CSS px = DIP)", () => {
    expect(TITLE_BAR_HEIGHT).toBe(32);
  });

  it("titleBar가 없는 이전 저장값 640×384 → 640×416, x·y 그대로", () => {
    expect(parseWindowState(OLD)).toEqual({ ...OLD, height: 416 });
  });

  it("titleBar: 32인 저장값은 그대로", () => {
    expect(parseWindowState({ ...OLD, titleBar: 32 })).toEqual(OLD);
  });

  it("titleBar가 다른 높이면 그만큼 빼고 지금 띠 높이를 더한다", () => {
    expect(parseWindowState({ ...OLD, titleBar: 28 })).toEqual({
      ...OLD,
      height: 388,
    });
  });

  it("titleBar 모양이 틀리면 null", () => {
    for (const titleBar of ["32", -1, 1.5, null, 384, 400]) {
      expect(parseWindowState({ ...OLD, titleBar })).toBeNull();
    }
  });

  it("windowStateFile은 titleBar를 붙이고, 다시 읽으면 같은 값", () => {
    const state: WindowState = { ...OLD, height: 416 };
    const file = windowStateFile(state);
    expect(file).toEqual({ ...state, titleBar: TITLE_BAR_HEIGHT });
    expect(parseWindowState(file)).toEqual(state);
  });
});
