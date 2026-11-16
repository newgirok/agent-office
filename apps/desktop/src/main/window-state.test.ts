import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIZE,
  MIN_SIZE,
  WINDOW_MARGIN,
  parseWindowState,
  restoreBounds,
  type Rect,
  type SavedWindowState,
  type WindowState,
} from "./window-state.ts";

const PRIMARY = { x: 0, y: 0, width: 1920, height: 1080 };
const PRIMARY_WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 };
const PRIMARY_INFO = { workArea: PRIMARY_WORK_AREA };
const SECOND = { x: 1920, y: 0, width: 1280, height: 1024 };
const LEFT = { x: -1280, y: -200, width: 1280, height: 1024 };

const DEFAULT_STATE: WindowState = {
  x: 1920 - 960 - WINDOW_MARGIN,
  y: 1040 - 608 - WINDOW_MARGIN,
  width: 960,
  height: 608,
  alwaysOnTop: false,
};

function savedOf(state: WindowState, legacy: boolean): SavedWindowState {
  return { ...state, legacy };
}

describe("restoreBounds", () => {
  it("기본 창 CSS 960×608(576 + 띠 32), 최소 창 480×320(사무실 480×288 + 띠 32)", () => {
    expect(DEFAULT_SIZE).toEqual({ width: 960, height: 608 });
    expect(MIN_SIZE).toEqual({ width: 480, height: 320 });
  });

  it("저장값이 없으면 주 작업 영역 오른쪽 아래에 기본 크기", () => {
    expect(restoreBounds(null, [PRIMARY], PRIMARY_INFO)).toEqual(DEFAULT_STATE);
  });

  it("작업 영역이 기본 크기보다 작으면 작업 영역에 맞추되 최소 크기는 지킨다", () => {
    const small = { x: 0, y: 0, width: 1024, height: 592 };
    expect(restoreBounds(null, [small], { workArea: small })).toEqual({
      x: 1024 - 960 - WINDOW_MARGIN,
      y: 0,
      width: 960,
      height: 592,
      alwaysOnTop: false,
    });
    const tiny = { x: 0, y: 0, width: 200, height: 100 };
    expect(restoreBounds(null, [tiny], { workArea: tiny })).toMatchObject({
      width: 480,
      height: 320,
    });
  });

  it.each<[string, WindowState, boolean, readonly Rect[], WindowState]>([
    [
      "정상 저장값(legacy: false)은 그대로",
      { x: 200, y: 100, width: 800, height: 480, alwaysOnTop: true },
      false,
      [PRIMARY],
      { x: 200, y: 100, width: 800, height: 480, alwaysOnTop: true },
    ],
    [
      "두 번째 모니터에 있던 창(legacy: false)은 그 모니터가 있으면 그대로",
      { x: 2200, y: 300, width: 640, height: 384, alwaysOnTop: false },
      false,
      [PRIMARY, SECOND],
      { x: 2200, y: 300, width: 640, height: 384, alwaysOnTop: false },
    ],
    [
      "사라진 모니터 좌표면(legacy: false) 기본 위치(크기는 저장값, 항상 위도 저장값)",
      { x: 2200, y: 300, width: 800, height: 480, alwaysOnTop: true },
      false,
      [PRIMARY],
      {
        x: 1920 - 800 - WINDOW_MARGIN,
        y: 1040 - 480 - WINDOW_MARGIN,
        width: 800,
        height: 480,
        alwaysOnTop: true,
      },
    ],
    [
      "모니터 가장자리에 몇 픽셀만 걸쳐 있으면(legacy: false) 사라진 것으로 본다",
      { x: 1915, y: 1075, width: 640, height: 384, alwaysOnTop: false },
      false,
      [PRIMARY],
      {
        x: 1920 - 640 - WINDOW_MARGIN,
        y: 1040 - 384 - WINDOW_MARGIN,
        width: 640,
        height: 384,
        alwaysOnTop: false,
      },
    ],
    [
      "기본 위치로 되돌릴 때 저장 크기(legacy: false)가 주 작업 영역보다 크면 작업 영역에 맞춘다",
      { x: 5000, y: 0, width: 2500, height: 1400, alwaysOnTop: false },
      false,
      [PRIMARY],
      { x: 0, y: 0, width: 1920, height: 1040, alwaysOnTop: false },
    ],
    [
      "음수 좌표 보조 모니터(legacy: false, 왼쪽·위)에 있던 창은 그 모니터가 있으면 그대로",
      { x: -1000, y: -100, width: 640, height: 384, alwaysOnTop: false },
      false,
      [PRIMARY, LEFT],
      { x: -1000, y: -100, width: 640, height: 384, alwaysOnTop: false },
    ],
    [
      "음수 좌표 보조 모니터(legacy: false)가 사라지면 기본 위치(크기는 저장값 그대로)",
      { x: -1000, y: -100, width: 640, height: 384, alwaysOnTop: false },
      false,
      [PRIMARY],
      {
        x: 1920 - 640 - WINDOW_MARGIN,
        y: 1040 - 384 - WINDOW_MARGIN,
        width: 640,
        height: 384,
        alwaysOnTop: false,
      },
    ],
    [
      "`legacy: false` 480×320은 그대로",
      { x: 200, y: 100, width: 480, height: 320, alwaysOnTop: false },
      false,
      [PRIMARY],
      { x: 200, y: 100, width: 480, height: 320, alwaysOnTop: false },
    ],
    [
      "최소보다 작은 `legacy: false` 320×192는 같은 x·y에 최소 480×320으로 키운다",
      { x: 200, y: 100, width: 320, height: 192, alwaysOnTop: false },
      false,
      [PRIMARY],
      { x: 200, y: 100, width: 480, height: 320, alwaysOnTop: false },
    ],
    [
      "legacy 480×320(alwaysOnTop: true)은 작은 저장값이라 기본 자리 960×608로",
      { x: 600, y: 300, width: 480, height: 320, alwaysOnTop: true },
      true,
      [PRIMARY],
      {
        x: 1920 - 960 - WINDOW_MARGIN,
        y: 1040 - 608 - WINDOW_MARGIN,
        width: 960,
        height: 608,
        alwaysOnTop: true,
      },
    ],
    [
      "legacy 1200×800은 960×608보다 커서 그대로",
      { x: 100, y: 50, width: 1200, height: 800, alwaysOnTop: false },
      true,
      [PRIMARY],
      { x: 100, y: 50, width: 1200, height: 800, alwaysOnTop: false },
    ],
    [
      "legacy 960×608은 기본 크기와 같아서(작지 않음) 그대로",
      { x: 100, y: 50, width: 960, height: 608, alwaysOnTop: false },
      true,
      [PRIMARY],
      { x: 100, y: 50, width: 960, height: 608, alwaysOnTop: false },
    ],
  ])("%s", (_label, saved, legacy, displays, expected) => {
    expect(
      restoreBounds(savedOf(saved, legacy), displays, PRIMARY_INFO),
    ).toEqual(expected);
  });
});

describe("parseWindowState", () => {
  it("모양이 맞으면 그 값(모르는 필드는 버림)", () => {
    expect(
      parseWindowState({
        x: -100,
        y: 20,
        width: 640,
        height: 384,
        alwaysOnTop: true,
        titleBar: 32,
        version: 2,
        extra: 1,
      }),
    ).toEqual({
      x: -100,
      y: 20,
      width: 640,
      height: 384,
      alwaysOnTop: true,
      legacy: false,
    });
  });

  it("모양이 틀리면 null", () => {
    const good = {
      x: 0,
      y: 0,
      width: 640,
      height: 384,
      alwaysOnTop: false,
      version: 2,
    };
    const bad: unknown[] = [
      null,
      undefined,
      "x",
      42,
      [],
      { ...good, x: "0" },
      { ...good, y: Number.NaN },
      { ...good, width: Number.POSITIVE_INFINITY },
      { ...good, height: 0 },
      { ...good, width: -1 },
      { ...good, x: 1.5 },
      { ...good, alwaysOnTop: "true" },
      { x: 0, y: 0, width: 640, height: 384, version: 2 },
    ];
    for (const raw of bad) {
      expect(parseWindowState(raw)).toBeNull();
    }
  });
});
