/**
 * 이름표 글 줄임(Task 14 fix round 1) — 순수 `createLabelFitter`(칸 폭에 맞춰
 * 가운데 줄임·키별 캐시)와, `overlay.ts`에 실제로 걸려 있는지(칸보다 긴 글이
 * 줄어 쓰이고, 같은 프레임을 두 번 update해도 측정기가 더 안 불리는지)를 본다.
 */

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { createLabelFitter, LABEL_BOX_INSET_PX } from "./overlay-label-fit.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { fitView } from "./view-fit.ts";

/** 글자 수 × 10px로 어림잡는 가짜 측정기. */
const charWidth = (text: string): number => Array.from(text).length * 10;

describe("createLabelFitter", () => {
  it("칸에 맞는 글은 그대로", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);
    expect(fitter.fit("a", "짧음", 100)).toBe("짧음");
  });

  it("칸보다 길면 …를 품고 앞·뒤가 원문, 잰 폭 ≤ 칸 폭", () => {
    const fitter = createLabelFitter(charWidth);
    const label = "abcdefghij";
    const boxWidthPx = 52; // 글 칸 = 52 - LABEL_BOX_INSET_PX(12) = 40px
    const text = fitter.fit("a", label, boxWidthPx);

    expect(text).toContain("…");
    expect(text).not.toBe(label);
    const [head, tail] = text.split("…");
    expect(label.startsWith(head ?? "")).toBe(true);
    expect(label.endsWith(tail ?? "")).toBe(true);
    expect(charWidth(text)).toBeLessThanOrEqual(
      boxWidthPx - LABEL_BOX_INSET_PX,
    );
  });

  it("같은 key·글·칸 폭이면 다시 안 잰다(캐시)", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);

    fitter.fit("a", "abcdefghij", 52);
    const callsAfterFirst = measure.mock.calls.length;
    fitter.fit("a", "abcdefghij", 52);

    expect(measure.mock.calls.length).toBe(callsAfterFirst);
  });

  it("글이나 칸 폭이 바뀌면 다시 잰다", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);

    fitter.fit("a", "abcdefghij", 52);
    const callsAfterFirst = measure.mock.calls.length;
    fitter.fit("a", "abcdefghik", 52);
    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterFirst);

    const callsAfterSecond = measure.mock.calls.length;
    fitter.fit("a", "abcdefghik", 80);
    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterSecond);
  });

  it("release(key) 뒤엔 캐시가 없어 다시 잰다", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);

    fitter.fit("a", "abcdefghij", 52);
    const callsAfterFirst = measure.mock.calls.length;
    fitter.release("a");
    fitter.fit("a", "abcdefghij", 52);

    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });
});

describe("overlay.ts에 걸린 이름표 줄임", () => {
  let container: HTMLDivElement;
  let overlay: Overlay;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(() => {
    overlay.destroy();
    container.remove();
  });

  function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
    return {
      key: "a",
      x: 100,
      y: 90,
      pose: "stand",
      icon: null,
      iconLift: 0,
      look: 0,
      deskId: 0,
      monitor: null,
      bubble: "",
      status: "working",
      label: "office-3d",
      visible: true,
      roleIcon: "crown",
      lead: true,
      updatedAt: 0,
      ...over,
    };
  }

  function labelOf(): HTMLElement {
    const el = container.querySelector<HTMLElement>(
      '[data-key="a"][data-part="label"]',
    );
    if (el === null) throw new Error("이름표가 없다");
    return el;
  }

  it("칸보다 긴 이름표 글이 줄어 쓰인다 — CSS 말줄임이 또 자르지 않게", () => {
    const labelMeasure = vi.fn(charWidth);
    overlay = createOverlay(container, { labelMeasure });
    // 아주 작은 창 바로 위(작은 창이면 글자가 숨어 비교가 안 된다) — 칸이 좁다.
    overlay.update([frame()], fitView(720, 432));

    const text = labelOf().textContent ?? "";
    expect(text).toContain("…");
    expect(charWidth(text)).toBeLessThanOrEqual(
      Number(labelOf().style.maxWidth.replace("px", "")) - LABEL_BOX_INSET_PX,
    );
  });

  it("같은 프레임·fit으로 두 번 update해도 측정기가 더 안 불린다", () => {
    const labelMeasure = vi.fn(charWidth);
    overlay = createOverlay(container, { labelMeasure });
    const fit = fitView(720, 432);

    overlay.update([frame()], fit);
    const callsAfterFirst = labelMeasure.mock.calls.length;
    overlay.update([frame()], fit);

    expect(labelMeasure.mock.calls.length).toBe(callsAfterFirst);
  });
});
