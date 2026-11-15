import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEVICE_SIZE,
  MIN_SIZE,
  WINDOW_MARGIN,
  parseWindowState,
  restoreBounds,
  type WindowState,
} from "./window-state.ts";

const PRIMARY = { x: 0, y: 0, width: 1920, height: 1080 };
const PRIMARY_WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 };
const PRIMARY_INFO = { workArea: PRIMARY_WORK_AREA, scaleFactor: 1 };

const DEFAULT_STATE: WindowState = {
  x: 1920 - 960 - WINDOW_MARGIN,
  y: 1040 - 608 - WINDOW_MARGIN,
  width: 960,
  height: 608,
  alwaysOnTop: false,
};

describe("restoreBounds", () => {
  it("기본 사무실 영역 기기 픽셀 960×576, 최소 창 480×320(사무실 480×288 + 띠 32)", () => {
    expect(DEFAULT_DEVICE_SIZE).toEqual({ width: 960, height: 576 });
    expect(MIN_SIZE).toEqual({ width: 480, height: 320 });
  });

  it("저장값이 없으면 주 작업 영역 오른쪽 아래에 기본 크기", () => {
    expect(restoreBounds(null, [PRIMARY], PRIMARY_INFO)).toEqual(DEFAULT_STATE);
  });

  it("작업 영역 원점이 0이 아니어도 그 안 오른쪽 아래", () => {
    const workArea = { x: 100, y: 50, width: 1000, height: 700 };
    expect(
      restoreBounds(null, [workArea], { workArea, scaleFactor: 1 }),
    ).toEqual({
      x: 100 + 1000 - 960 - WINDOW_MARGIN,
      y: 50 + 700 - 608 - WINDOW_MARGIN,
      width: 960,
      height: 608,
      alwaysOnTop: false,
    });
  });

  it("정상 저장값은 그대로", () => {
    const saved: WindowState = {
      x: 200,
      y: 100,
      width: 800,
      height: 480,
      alwaysOnTop: true,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_INFO)).toEqual(saved);
  });

  it("두 번째 모니터에 있던 창은 그 모니터가 있으면 그대로", () => {
    const second = { x: 1920, y: 0, width: 1280, height: 1024 };
    const saved: WindowState = {
      x: 2200,
      y: 300,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY, second], PRIMARY_INFO)).toEqual(
      saved,
    );
  });

  it("사라진 모니터 좌표면 기본 위치(크기는 저장값, 항상 위도 저장값)", () => {
    const saved: WindowState = {
      x: 2200,
      y: 300,
      width: 800,
      height: 480,
      alwaysOnTop: true,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_INFO)).toEqual({
      x: 1920 - 800 - WINDOW_MARGIN,
      y: 1040 - 480 - WINDOW_MARGIN,
      width: 800,
      height: 480,
      alwaysOnTop: true,
    });
  });

  it("모니터 가장자리에 몇 픽셀만 걸쳐 있으면 사라진 것으로 본다(크기는 3단계 기본 640×384 그대로)", () => {
    const saved: WindowState = {
      x: 1915,
      y: 1075,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_INFO)).toEqual({
      x: 1920 - 640 - WINDOW_MARGIN,
      y: 1040 - 384 - WINDOW_MARGIN,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    });
  });

  it("최소보다 작은 값 320×192는 같은 x·y에 최소 480×320으로 키운다", () => {
    const saved: WindowState = {
      x: 200,
      y: 100,
      width: 320,
      height: 192,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_INFO)).toEqual({
      ...saved,
      width: 480,
      height: 320,
    });
  });

  it("작업 영역이 기본 크기보다 작으면 작업 영역에 맞추되 최소 크기는 지킨다", () => {
    const small = { x: 0, y: 0, width: 500, height: 300 };
    expect(
      restoreBounds(null, [small], { workArea: small, scaleFactor: 1 }),
    ).toEqual({
      x: 0,
      y: 0,
      width: 500,
      height: 320,
      alwaysOnTop: false,
    });
    const tiny = { x: 0, y: 0, width: 200, height: 100 };
    expect(
      restoreBounds(null, [tiny], { workArea: tiny, scaleFactor: 1 }),
    ).toMatchObject({
      width: 480,
      height: 320,
    });
  });
});

describe("restoreBounds — 배율·보조 모니터", () => {
  it("기본 크기는 기기 픽셀 960×576를 주 모니터 배율로 나눈 CSS 크기 + 띠 32(최소 480×320)", () => {
    const sizeAt = (scaleFactor: number) => {
      const state = restoreBounds(null, [PRIMARY], {
        workArea: PRIMARY_WORK_AREA,
        scaleFactor,
      });
      return { width: state.width, height: state.height };
    };
    expect(sizeAt(1)).toEqual({ width: 960, height: 608 });
    expect(sizeAt(1.25)).toEqual({ width: 768, height: 493 });
    expect(sizeAt(1.5)).toEqual({ width: 640, height: 416 });
    expect(sizeAt(2.5)).toEqual({ width: 480, height: 320 });
  });

  it("기본 위치로 되돌릴 때 저장 크기가 주 작업 영역보다 크면 작업 영역에 맞춘다", () => {
    const saved: WindowState = {
      x: 5000,
      y: 0,
      width: 2500,
      height: 1400,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_INFO)).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1040,
      alwaysOnTop: false,
    });
  });

  const LEFT = { x: -1280, y: -200, width: 1280, height: 1024 };

  it("음수 좌표 보조 모니터(왼쪽·위)에 있던 창은 그 모니터가 있으면 그대로", () => {
    const saved: WindowState = {
      x: -1000,
      y: -100,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY, LEFT], PRIMARY_INFO)).toEqual(saved);
  });

  it("음수 좌표 보조 모니터가 사라지면 기본 위치(크기는 3단계 기본 640×384 그대로)", () => {
    const saved: WindowState = {
      x: -1000,
      y: -100,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_INFO)).toEqual({
      x: 1920 - 640 - WINDOW_MARGIN,
      y: 1040 - 384 - WINDOW_MARGIN,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    });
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
        extra: 1,
      }),
    ).toEqual({ x: -100, y: 20, width: 640, height: 384, alwaysOnTop: true });
  });

  it("모양이 틀리면 null", () => {
    const good = { x: 0, y: 0, width: 640, height: 384, alwaysOnTop: false };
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
      { x: 0, y: 0, width: 640, height: 384 },
    ];
    for (const raw of bad) {
      expect(parseWindowState(raw)).toBeNull();
    }
  });
});
