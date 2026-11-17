/**
 * 이름표 글 줄임(Task 14 fix round 1) — 순수 `createLabelFitter`(칸 폭에 맞춰
 * 가운데 줄임·키별 캐시)와, `overlay.ts`에 실제로 걸려 있는지(칸보다 긴 글이
 * 줄어 쓰이고, 같은 프레임을 두 번 update해도 측정기가 더 안 불리는지)를 본다.
 */

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterFrame } from "./director.ts";
import {
  createLabelFitter,
  LABEL_BOX_INSET_PX,
  labelBoxInset,
} from "./overlay-label-fit.ts";
import {
  createOverlay,
  LABEL_MAX_LOGICAL,
  LEAD_BRANCH_LABEL_MAX_LOGICAL,
  type Overlay,
} from "./overlay.ts";
import { fitView } from "./view-fit.ts";

/** 글자 수 × 10px로 어림잡는 가짜 측정기. */
const charWidth = (text: string): number => Array.from(text).length * 10;

describe("createLabelFitter", () => {
  it("칸에 맞는 글은 그대로, fellBack은 false", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);
    const result = fitter.fit("a", "짧음", 100, "working");
    expect(result.text).toBe("짧음");
    expect(result.fellBack).toBe(false);
  });

  it("칸보다 길면 …를 품고 앞·뒤가 원문, 잰 폭 ≤ 칸 폭", () => {
    const fitter = createLabelFitter(charWidth);
    const label = "abcdefghij";
    const boxWidthPx = 52; // 글 칸 = 52 - LABEL_BOX_INSET_PX(12) = 40px
    const { text } = fitter.fit("a", label, boxWidthPx, "working");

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

    fitter.fit("a", "abcdefghij", 52, "working");
    const callsAfterFirst = measure.mock.calls.length;
    fitter.fit("a", "abcdefghij", 52, "working");

    expect(measure.mock.calls.length).toBe(callsAfterFirst);
  });

  it("글이나 칸 폭이 바뀌면 다시 잰다", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);

    fitter.fit("a", "abcdefghij", 52, "working");
    const callsAfterFirst = measure.mock.calls.length;
    fitter.fit("a", "abcdefghik", 52, "working");
    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterFirst);

    const callsAfterSecond = measure.mock.calls.length;
    fitter.fit("a", "abcdefghik", 80, "working");
    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterSecond);
  });

  it("release(key) 뒤엔 캐시가 없어 다시 잰다", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);

    fitter.fit("a", "abcdefghij", 52, "working");
    const callsAfterFirst = measure.mock.calls.length;
    fitter.release("a");
    fitter.fit("a", "abcdefghij", 52, "working");

    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });
});

describe("createLabelFitter — fallback(줄인 뒤 원문 글자 묶음 6개 미만 남으면 대체)", () => {
  it("줄인 뒤 원문이 6글자 이상 남으면 fallback을 안 쓴다 — fellBack은 false", () => {
    const fitter = createLabelFitter(charWidth);
    // 칸 100(가용 88) — "office-3d"(9글자) 중 6글자 이상 남을 만큼 넉넉하다.
    const result = fitter.fit("a", "office-3d", 100, "working", "리드 1");
    expect(result.text).toContain("…");
    expect(result.fellBack).toBe(false);
    const [head = "", tail = ""] = result.text.split("…");
    expect(head.length + tail.length).toBeGreaterThanOrEqual(6);
  });

  it("줄인 뒤 원문이 6글자 미만만 남으면 fallback 글로 바꿔 돌려준다 — fellBack은 true", () => {
    const fitter = createLabelFitter(charWidth);
    // 칸 52(가용 40) — 원문이 3글자만 남는다(6 미만).
    const result = fitter.fit("a", "office-3d", 52, "working", "리드 1");
    expect(result.text).toBe("리드 1");
    expect(result.fellBack).toBe(true);
  });

  it("fallbackText — fellBack이 false여도 fallback을 같은 칸에 맞춘 글을 함께 돌려준다(재측정 없는 구역 두 번째 단계가 읽는 값)", () => {
    const fitter = createLabelFitter(charWidth);
    const result = fitter.fit("a", "office-3d", 100, "working", "리드 1");
    expect(result.fellBack).toBe(false);
    expect(result.fallbackText).toBe("리드 1");
  });

  it("fallback이 없으면(undefined) 원문을 그대로 줄이고, fallbackText는 null", () => {
    const fitter = createLabelFitter(charWidth);
    const result = fitter.fit("a", "office-3d", 52, "working");
    expect(result.text).not.toBe("리드 1");
    expect(result.text).toContain("…");
    expect(result.fallbackText).toBeNull();
  });

  it("key·글·칸 폭·상태가 같아도 fallback이 바뀌면 다시 잰다", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);
    fitter.fit("a", "office-3d", 52, "working", "리드 1");
    const callsAfterFirst = measure.mock.calls.length;
    fitter.fit("a", "office-3d", 52, "working", "리드 2");
    expect(measure.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("역할 표 밖 이름 fallback(앞 6글자 + …)도 칸에 맞으면 더 안 줄고 그대로(설계 §3.2) — 꼬리 쪽 글자만 비싼 가짜 측정기로, 원문은 떨어지고 fallback은 그대로 드는 경우", () => {
    // "custom-worker"의 keep(6)은 꼬리에 넓은 "k","e","r"이 들어가 칸(100)을
    // 넘지만(130), fallback "custom…"은 앞 6글자(좁은 글자)만 써서 그대로 든다(70).
    const wideTail = (text: string): number =>
      Array.from(text).reduce(
        (sum, ch) => sum + (ch === "k" || ch === "e" || ch === "r" ? 30 : 10),
        0,
      );
    const fitter = createLabelFitter(wideTail);
    // boxWidthPx 112 - inset(working, 12) = 가용 100.
    const result = fitter.fit("a", "custom-worker", 112, "working", "custom…");
    expect(result.fellBack).toBe(true);
    expect(result.text).toBe("custom…");
  });
});

describe("createLabelFitter — 상태별 글꼴·여백(.waiting 굵게, 상태 오른쪽 테두리 2px)", () => {
  /** 굵으면 글자마다 1px 더 넓은 가짜 측정기. */
  const boldAware = (text: string, bold: boolean): number =>
    Array.from(text).length * (bold ? 11 : 10);
  const LABEL = "abcdefghij"; // 보통 100px
  const BOX = 112; // 보통 글 칸 112 - 12 = 100px — 일하는 중이면 딱 맞는다

  it("상태 여백 — 일하는 중 12, 기다림·막힘·끝남은 오른쪽 테두리가 2px라 13", () => {
    expect(labelBoxInset("working")).toBe(LABEL_BOX_INSET_PX);
    expect(labelBoxInset("idle")).toBe(LABEL_BOX_INSET_PX);
    for (const status of ["waiting", "failed", "done"] as const) {
      expect(labelBoxInset(status)).toBe(LABEL_BOX_INSET_PX + 1);
    }
  });

  it("일하는 중은 그대로, 기다림은 굵은 글꼴로 재서 13px 여백 안에 줄인다", () => {
    const measure = vi.fn(boldAware);
    const fitter = createLabelFitter(measure);
    expect(fitter.fit("a", LABEL, BOX, "working").text).toBe(LABEL);

    const { text } = fitter.fit("b", LABEL, BOX, "waiting");
    expect(text).toContain("…");
    expect(boldAware(text, true)).toBeLessThanOrEqual(
      BOX - labelBoxInset("waiting"),
    );
    expect(measure).toHaveBeenCalledWith(expect.any(String), true);
  });

  it("막힘은 굵지 않게 재지만 여백 하나 더(13) — 100px 글이 99px 칸에 줄어든다", () => {
    const measure = vi.fn(boldAware);
    const fitter = createLabelFitter(measure);
    const { text } = fitter.fit("a", LABEL, BOX, "failed");
    expect(text).toContain("…");
    expect(boldAware(text, false)).toBeLessThanOrEqual(BOX - 13);
    expect(measure.mock.calls.every(([, bold]) => !bold)).toBe(true);
  });

  it("같은 key·글·칸 폭이어도 상태가 바뀌면 다시 맞춘다", () => {
    const fitter = createLabelFitter(boldAware);
    expect(fitter.fit("a", LABEL, BOX, "working").text).toBe(LABEL);
    expect(fitter.fit("a", LABEL, BOX, "waiting").text).toContain("…");
    expect(fitter.fit("a", LABEL, BOX, "working").text).toBe(LABEL);
  });

  it("같은 상태를 반복하면 측정 0", () => {
    const measure = vi.fn(boldAware);
    const fitter = createLabelFitter(measure);
    fitter.fit("a", LABEL, BOX, "waiting");
    const callsAfterFirst = measure.mock.calls.length;
    fitter.fit("a", LABEL, BOX, "waiting");
    fitter.fit("a", LABEL, BOX, "waiting");
    expect(measure.mock.calls.length).toBe(callsAfterFirst);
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
      zone: 0,
      monitor: null,
      bubble: "",
      status: "working",
      label: "office-3d",
      folder: "app",
      visible: true,
      roleIcon: "crown",
      lead: true,
      leaving: false,
      labelFallback: null,
      updatedAt: 0,
      ...over,
    };
  }

  function labelOf(key = "a"): HTMLElement {
    const el = container.querySelector<HTMLElement>(
      `[data-key="${key}"][data-part="label"]`,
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

  it("기다림 이름표는 굵은 글꼴로 재고, 상태 여백(13) 안에 들어간다", () => {
    const labelMeasure = vi.fn(
      (text: string, bold: boolean) => charWidth(text) + (bold ? 5 : 0),
    );
    overlay = createOverlay(container, { labelMeasure });
    overlay.update([frame({ status: "waiting" })], fitView(720, 432));

    expect(labelMeasure).toHaveBeenCalledWith(expect.any(String), true);
    const text = labelOf().textContent ?? "";
    expect(charWidth(text) + 5).toBeLessThanOrEqual(
      Number(labelOf().style.maxWidth.replace("px", "")) -
        labelBoxInset("waiting"),
    );
  });

  it("labelFallback이 있으면 칸이 LEAD_BRANCH_LABEL_MAX_LOGICAL(44)×scale — 보통(28)보다 넓다", () => {
    const labelMeasure = vi.fn(charWidth);
    overlay = createOverlay(container, { labelMeasure });
    const fit = fitView(960, 576);

    overlay.update([frame({ key: "a", labelFallback: "리드 1" })], fit);
    const wideBox = Number(labelOf().style.maxWidth.replace("px", ""));
    expect(wideBox).toBe(
      Math.round(LEAD_BRANCH_LABEL_MAX_LOGICAL * fit.logicalScale),
    );
    expect(wideBox).toBeGreaterThan(
      Math.round(LABEL_MAX_LOGICAL * fit.logicalScale),
    );
  });

  it("넓어진 칸에도 측정기 6px/글자면 브랜치 꼬리가 줄지 않고 그대로 들어간다", () => {
    const sixPxPerChar = (text: string): number => Array.from(text).length * 6;
    overlay = createOverlay(container, { labelMeasure: sixPxPerChar });
    overlay.update(
      [frame({ key: "a", label: "office-3d", labelFallback: "리드 1" })],
      fitView(960, 576),
    );

    expect(labelOf().textContent).toBe("office-3d");
  });

  it("칸이 좁아 원문 6글자 미만만 남으면 꼬리 대신 리드 순번(fallback)으로", () => {
    const labelMeasure = vi.fn(charWidth);
    overlay = createOverlay(container, { labelMeasure });
    overlay.update(
      [frame({ key: "a", label: "office-3d", labelFallback: "리드 1" })],
      fitView(960, 576),
    );

    expect(labelOf().textContent).toBe("리드 1");
  });

  describe("같은 구역 리드 이름표는 한 방식으로(설계 §3.1)", () => {
    it("같은 구역 리드 둘, 하나만 칸이 좁아 떨어지면 둘 다 리드 번호로", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      overlay.update(
        [
          // 같은 구역(zone 0). "office-3d"는 이 칸·측정기에서 혼자 떨어지는
          // 길이(위 테스트와 같다), "ab"는 짧아 그대로 들어간다 — §0이 말한
          // "main과 리드 2로 섞이는" 바로 그 모양.
          frame({
            key: "a",
            deskId: 0,
            zone: 0,
            label: "office-3d",
            labelFallback: "리드 1",
          }),
          frame({
            key: "b",
            deskId: 1,
            zone: 0,
            label: "ab",
            labelFallback: "리드 2",
          }),
        ],
        fitView(960, 576),
      );

      expect(labelOf("a").textContent).toBe("리드 1");
      expect(labelOf("b").textContent).toBe("리드 2");
    });

    it("둘 다 6글자 이상 남으면(아무도 안 떨어지면) 꼬리 그대로", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      overlay.update(
        [
          frame({
            key: "a",
            deskId: 0,
            zone: 0,
            label: "ab",
            labelFallback: "리드 1",
          }),
          frame({
            key: "b",
            deskId: 1,
            zone: 0,
            label: "cd",
            labelFallback: "리드 2",
          }),
        ],
        fitView(960, 576),
      );

      expect(labelOf("a").textContent).toBe("ab");
      expect(labelOf("b").textContent).toBe("cd");
    });

    it("다른 구역 리드는 영향 없음 — 같은 틱에 한쪽 구역만 떨어져도 다른 구역은 그대로", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      overlay.update(
        [
          frame({
            key: "a",
            deskId: 0,
            zone: 0,
            label: "office-3d",
            labelFallback: "리드 1",
          }),
          frame({
            key: "b",
            deskId: 6,
            zone: 1,
            label: "ab",
            labelFallback: "리드 1",
          }),
        ],
        fitView(960, 576),
      );

      expect(labelOf("a").textContent).toBe("리드 1");
      expect(labelOf("b").textContent).toBe("ab");
    });

    it("같은 틱을 두 번 돌려도 측정 횟수가 늘지 않는다(두 번째 단계는 캐시만 읽음)", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      const fit = fitView(960, 576);
      const frames = [
        frame({
          key: "a",
          deskId: 0,
          zone: 0,
          label: "office-3d",
          labelFallback: "리드 1",
        }),
        frame({
          key: "b",
          deskId: 1,
          zone: 0,
          label: "ab",
          labelFallback: "리드 2",
        }),
      ];

      overlay.update(frames, fit);
      const callsAfterFirst = labelMeasure.mock.calls.length;
      overlay.update(frames, fit);

      expect(labelMeasure.mock.calls.length).toBe(callsAfterFirst);
      expect(labelOf("a").textContent).toBe("리드 1");
      expect(labelOf("b").textContent).toBe("리드 2");
    });

    it("퇴장 중(deskId null) 리드도 구역 묶음에 들어간다(설계 §3.1, 고치기 1회차) — 같은 구역에서 남은 리드가 떨어지면 퇴장 중 리드도 리드 번호로", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      overlay.update(
        [
          frame({
            key: "a",
            deskId: 0,
            zone: 0,
            label: "office-3d",
            labelFallback: "리드 1",
          }),
          // 퇴장 중 — 책상 자리는 없어도(deskId null) 팀 구역은 그대로 0.
          frame({
            key: "b",
            deskId: null,
            zone: 0,
            leaving: true,
            label: "ab",
            labelFallback: "리드 2",
          }),
        ],
        fitView(960, 576),
      );

      expect(labelOf("a").textContent).toBe("리드 1");
      expect(labelOf("b").textContent).toBe("리드 2");
    });
  });

  describe("역할 표 밖 이름도 44칸(설계 §3.2)", () => {
    it("labelFallback이 있으면 서브에이전트도 칸 44×scale, 들어가면 원문 그대로", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      const fit = fitView(960, 576);
      overlay.update(
        [
          frame({
            key: "a",
            lead: false,
            label: "cw",
            labelFallback: "cw…",
          }),
        ],
        fit,
      );

      const box = Number(labelOf().style.maxWidth.replace("px", ""));
      expect(box).toBe(
        Math.round(LEAD_BRANCH_LABEL_MAX_LOGICAL * fit.logicalScale),
      );
      expect(labelOf().textContent).toBe("cw");
    });

    it("칸이 좁으면(원문 6글자 미만만 남으면) 원문 대신 fallback이 든다 — 글자별 칸이 같은 가짜 측정기에선 fallback도 더 줄 수 있다(설계 §3.2, 빌더 결정)", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      overlay.update(
        [
          frame({
            key: "a",
            lead: false,
            label: "custom-worker",
            labelFallback: "custom…",
          }),
        ],
        fitView(960, 576),
      );

      const text = labelOf().textContent ?? "";
      const box = Number(labelOf().style.maxWidth.replace("px", ""));
      expect(text).not.toBe("custom-worker");
      expect(text).toContain("…");
      expect(charWidth(text)).toBeLessThanOrEqual(box - LABEL_BOX_INSET_PX);
    });

    it("역할 표 안 이름은 labelFallback이 null — 칸 28(보통), 구역 통일과 무관", () => {
      const labelMeasure = vi.fn(charWidth);
      overlay = createOverlay(container, { labelMeasure });
      const fit = fitView(960, 576);
      overlay.update(
        [frame({ key: "a", lead: false, label: "리뷰", labelFallback: null })],
        fit,
      );

      const box = Number(labelOf().style.maxWidth.replace("px", ""));
      expect(box).toBe(Math.round(LABEL_MAX_LOGICAL * fit.logicalScale));
    });
  });
});
