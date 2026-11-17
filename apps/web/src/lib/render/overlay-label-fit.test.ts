/**
 * 이름표 글 줄임(Task 14 fix round 1) — 순수 `createLabelFitter`(칸 폭에 맞춰
 * 가운데 줄임·키별 캐시). `overlay.ts`에 걸린 모습은 `overlay-label-fit-overlay.test.ts`·
 * `overlay-label-zone.test.ts`(250줄 넘어 나눔).
 */

import { describe, expect, it, vi } from "vitest";
import {
  createLabelFitter,
  LABEL_BOX_INSET_PX,
  labelBoxInset,
} from "./overlay-label-fit.ts";
import { charWidth } from "./overlay-label-test-kit.ts";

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

describe("createLabelFitter — 이름표 상자 폭(말풍선이 피할 장애물, Ruling 7)", () => {
  it("width = 글 폭 + 여백(칸 폭 이하), fallbackWidth도 같은 방식, 캐시면 측정 0", () => {
    const measure = vi.fn(charWidth);
    const fitter = createLabelFitter(measure);
    const short = fitter.fit("a", "ab", 100, "working", "리드 1");
    expect(short.width).toBe(20 + LABEL_BOX_INSET_PX);
    expect(short.fallbackWidth).toBe(40 + LABEL_BOX_INSET_PX);

    const long = fitter.fit("b", "abcdefghijklmnop", 52, "working");
    expect(long.width).toBeLessThanOrEqual(52);
    expect(long.fallbackWidth).toBeNull();

    const calls = measure.mock.calls.length;
    expect(fitter.fit("a", "ab", 100, "working", "리드 1").width).toBe(
      short.width,
    );
    expect(measure.mock.calls.length).toBe(calls);
  });
});
