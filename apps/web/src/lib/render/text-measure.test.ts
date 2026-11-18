// 말풍선 글 폭 재기 캐시 — 설계 §3.8, Task 8 브리프 Step 1.
// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { OVERLAY_FONT_FAMILY } from "./overlay-font.ts";
import {
  createLabelMeasurer,
  createTextMeasurer,
  measureFont,
  measureLabelFont,
  offscreenMeasure,
  onFontsLoaded,
} from "./text-measure.ts";

it("같은 (글, 상태) 10번 — raw는 1번만 불린다", () => {
  const raw = vi.fn(() => 42);
  const measure = createTextMeasurer(raw);

  for (let i = 0; i < 10; i++) {
    expect(measure("auth.ts 읽는 중", "working")).toBe(42);
  }

  expect(raw).toHaveBeenCalledTimes(1);
});

it("같은 글이라도 상태가 다르면 따로 잰다", () => {
  const raw = vi.fn(() => 42);
  const measure = createTextMeasurer(raw);

  measure("같은 글", "working");
  measure("같은 글", "waiting");

  expect(raw).toHaveBeenCalledTimes(2);
});

it("limit 2에서 셋째 (글, 상태)는 비우고 다시 잰다", () => {
  const raw = vi.fn((text: string) => text.length);
  const measure = createTextMeasurer(raw, 2);

  measure("첫째", "working");
  measure("둘째", "working");
  expect(raw).toHaveBeenCalledTimes(2);

  measure("셋째", "working");
  expect(raw).toHaveBeenCalledTimes(3);

  // 비워졌으니 "첫째"를 다시 재면 raw가 또 불린다.
  measure("첫째", "working");
  expect(raw).toHaveBeenCalledTimes(4);
});

it("offscreenMeasure — OffscreenCanvas가 없으면(jsdom) 글자 수 × 12 + 16", () => {
  const measure = offscreenMeasure();

  expect(measure("가나다", "working")).toBe(3 * 12 + 16);
  expect(measure("", "working")).toBe(16);
});

it("measureFont — 기다림·막힘만 굵게, 모두 오버레이 글꼴(OVERLAY_FONT_FAMILY)", () => {
  expect(measureFont("waiting").startsWith("bold ")).toBe(true);
  expect(measureFont("failed").startsWith("bold ")).toBe(true);
  expect(measureFont("working").startsWith("bold ")).toBe(false);
  for (const status of ["waiting", "failed", "working"] as const) {
    expect(measureFont(status).endsWith(OVERLAY_FONT_FAMILY)).toBe(true);
  }
});

it("measureLabelFont — 기다림 이름표(bold)만 굵게, 11px 오버레이 글꼴", () => {
  expect(measureLabelFont()).toBe(`11px ${OVERLAY_FONT_FAMILY}`);
  expect(measureLabelFont(true)).toBe(`bold 11px ${OVERLAY_FONT_FAMILY}`);
});

it("createLabelMeasurer — 같은 글이라도 굵기가 다르면 따로 재고, 같으면 한 번", () => {
  const raw = vi.fn(
    (text: string, bold: boolean) => text.length + (bold ? 1 : 0),
  );
  const measure = createLabelMeasurer(raw);

  expect(measure("abc", false)).toBe(3);
  expect(measure("abc", true)).toBe(4);
  measure("abc", true);
  expect(raw).toHaveBeenCalledTimes(2);
});

it("onFontsLoaded — loadingdone마다 부르고, 멈추면 더 안 부른다(document.fonts가 없으면 아무 일 없음)", () => {
  const fonts = new EventTarget();
  const loaded = vi.fn();
  const stop = onFontsLoaded(fonts, loaded);

  fonts.dispatchEvent(new Event("loadingdone"));
  expect(loaded).toHaveBeenCalledTimes(1);
  stop();
  fonts.dispatchEvent(new Event("loadingdone"));
  expect(loaded).toHaveBeenCalledTimes(1);
  expect(() => onFontsLoaded(undefined, loaded)()).not.toThrow();
});
