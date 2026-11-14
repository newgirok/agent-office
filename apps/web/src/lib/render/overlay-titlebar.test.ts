import { expect, it } from "vitest";
import {
  avoidTitlebarOverlay,
  boxFromAnchor,
  controlsOverlayRect,
  TITLEBAR_AVOID_MARGIN,
} from "./overlay-titlebar.ts";

const STRIP = { x: 548, y: 0, width: 92, height: 28 };

it("겹치면 띠 아래(+ 여백)로 민 y를 돌려준다", () => {
  const box = { x: 520, y: 10, width: 192, height: 22 };
  expect(avoidTitlebarOverlay(box, STRIP)).toBe(
    STRIP.y + STRIP.height + TITLEBAR_AVOID_MARGIN,
  );
});

it("안 겹치면 원래 y 그대로", () => {
  const box = { x: 0, y: 10, width: 100, height: 22 };
  expect(avoidTitlebarOverlay(box, STRIP)).toBe(10);
});

it("금지 영역이 없으면(null) 원래 y 그대로", () => {
  const box = { x: 520, y: 10, width: 192, height: 22 };
  expect(avoidTitlebarOverlay(box, null)).toBe(10);
});

it("가로·세로 중 한쪽만 겹치면 밀지 않는다", () => {
  // 가로는 겹치지만 세로(y)가 띠 아래라 안 겹침.
  expect(
    avoidTitlebarOverlay({ x: 600, y: 100, width: 50, height: 22 }, STRIP),
  ).toBe(100);
  // 세로는 겹치지만 가로(x)가 띠 왼쪽이라 안 겹침.
  expect(
    avoidTitlebarOverlay({ x: 0, y: 10, width: 50, height: 22 }, STRIP),
  ).toBe(10);
});

it("boxFromAnchor — start·center·end 정렬로 가로 범위를 만든다", () => {
  expect(boxFromAnchor({ x: 100, align: "start" }, 40, 5, 22)).toEqual({
    x: 100,
    y: 5,
    width: 40,
    height: 22,
  });
  expect(boxFromAnchor({ x: 100, align: "end" }, 40, 5, 22)).toEqual({
    x: 60,
    y: 5,
    width: 40,
    height: 22,
  });
  expect(boxFromAnchor({ x: 100, align: "center" }, 40, 5, 22)).toEqual({
    x: 80,
    y: 5,
    width: 40,
    height: 22,
  });
});

it("controlsOverlayRect — 보이면 제목 표시줄 오른쪽부터 창 끝까지, host 기준으로", () => {
  const wco = {
    visible: true,
    getTitlebarAreaRect: () => ({ x: 0, y: 0, width: 548, height: 28 }),
  };
  expect(controlsOverlayRect(wco, { left: 10, top: 0 }, 640)).toEqual({
    x: 538,
    y: 0,
    width: 92,
    height: 28,
  });
});

it("controlsOverlayRect — 없거나 안 보이면 null(지금 동작 그대로)", () => {
  expect(controlsOverlayRect(undefined, { left: 0, top: 0 }, 640)).toBeNull();
  expect(controlsOverlayRect(null, { left: 0, top: 0 }, 640)).toBeNull();
  expect(
    controlsOverlayRect(
      {
        visible: false,
        getTitlebarAreaRect: () => ({ x: 0, y: 0, width: 548, height: 28 }),
      },
      { left: 0, top: 0 },
      640,
    ),
  ).toBeNull();
});

it("controlsOverlayRect — 버튼 자리가 없으면(제목 표시줄이 창 끝까지) null", () => {
  const wco = {
    visible: true,
    getTitlebarAreaRect: () => ({ x: 0, y: 0, width: 640, height: 28 }),
  };
  expect(controlsOverlayRect(wco, { left: 0, top: 0 }, 640)).toBeNull();
});
