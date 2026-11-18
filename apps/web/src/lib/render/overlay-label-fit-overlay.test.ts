/**
 * 이름표 글 줄임이 `overlay.ts`에 실제로 걸려 있는지(Task 14 fix round 1) — 칸보다 긴
 * 글이 줄어 쓰이고, 같은 프레임을 두 번 update해도 측정기가 더 안 불리는지, 역할 표 밖
 * 이름도 44칸인지(설계 §3.2).
 * `overlay-label-fit.test.ts`가 250줄을 넘어 나눴다.
 */

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LABEL_BOX_INSET_PX, labelBoxInset } from "./overlay-label-fit.ts";
import { charWidth, labelFrame, labelIn } from "./overlay-label-test-kit.ts";
import {
  createOverlay,
  LABEL_MAX_LOGICAL,
  LEAD_BRANCH_LABEL_MAX_LOGICAL,
  type Overlay,
} from "./overlay.ts";
import { fitView } from "./view-fit.ts";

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

const frame = labelFrame;
const labelOf = (key = "a"): HTMLElement => labelIn(container, key);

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

it("labelFallback이 있으면 칸이 LEAD_BRANCH_LABEL_MAX_LOGICAL(44)×scale — 보통(40)보다 넓다", () => {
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

  it("역할 표 안 이름은 labelFallback이 null — 칸 40(보통), 구역 통일과 무관", () => {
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
