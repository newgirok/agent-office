import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIZE,
  MIN_SIZE,
  WINDOW_MARGIN,
  parseWindowState,
  restoreBounds,
  type WindowState,
} from "./window-state.ts";

const PRIMARY = { x: 0, y: 0, width: 1920, height: 1080 };
const PRIMARY_WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 };

const DEFAULT_STATE: WindowState = {
  x: 1920 - 640 - WINDOW_MARGIN,
  y: 1040 - 384 - WINDOW_MARGIN,
  width: 640,
  height: 384,
  alwaysOnTop: false,
};

describe("restoreBounds", () => {
  it("기본 크기 640×384, 최소 320×192", () => {
    expect(DEFAULT_SIZE).toEqual({ width: 640, height: 384 });
    expect(MIN_SIZE).toEqual({ width: 320, height: 192 });
  });

  it("저장값이 없으면 주 작업 영역 오른쪽 아래에 기본 크기", () => {
    expect(restoreBounds(null, [PRIMARY], PRIMARY_WORK_AREA)).toEqual(
      DEFAULT_STATE,
    );
  });

  it("작업 영역 원점이 0이 아니어도 그 안 오른쪽 아래", () => {
    const workArea = { x: 100, y: 50, width: 1000, height: 700 };
    expect(restoreBounds(null, [workArea], workArea)).toEqual({
      x: 100 + 1000 - 640 - WINDOW_MARGIN,
      y: 50 + 700 - 384 - WINDOW_MARGIN,
      width: 640,
      height: 384,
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
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_WORK_AREA)).toEqual(saved);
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
    expect(restoreBounds(saved, [PRIMARY, second], PRIMARY_WORK_AREA)).toEqual(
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
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_WORK_AREA)).toEqual({
      x: 1920 - 800 - WINDOW_MARGIN,
      y: 1040 - 480 - WINDOW_MARGIN,
      width: 800,
      height: 480,
      alwaysOnTop: true,
    });
  });

  it("모니터 가장자리에 몇 픽셀만 걸쳐 있으면 사라진 것으로 본다", () => {
    const saved: WindowState = {
      x: 1915,
      y: 1075,
      width: 640,
      height: 384,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_WORK_AREA)).toEqual(
      DEFAULT_STATE,
    );
  });

  it("너무 작은 저장값은 320×192로 키운다", () => {
    const saved: WindowState = {
      x: 200,
      y: 100,
      width: 100,
      height: 50,
      alwaysOnTop: false,
    };
    expect(restoreBounds(saved, [PRIMARY], PRIMARY_WORK_AREA)).toEqual({
      ...saved,
      width: 320,
      height: 192,
    });
  });

  it("작업 영역이 기본 크기보다 작으면 작업 영역에 맞추되 최소 크기는 지킨다", () => {
    const small = { x: 0, y: 0, width: 500, height: 300 };
    expect(restoreBounds(null, [small], small)).toEqual({
      x: 0,
      y: 0,
      width: 500,
      height: 300,
      alwaysOnTop: false,
    });
    const tiny = { x: 0, y: 0, width: 200, height: 100 };
    expect(restoreBounds(null, [tiny], tiny)).toMatchObject({
      width: 320,
      height: 192,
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
