/**
 * 같은 구역 리드 이름표 통일(설계 §3.1)이 `overlay.ts`에 걸린 모습 — 강제된 이름표도 틱마다
 * 한 번만 쓴다(최종 리뷰 I-B1). `overlay-label-fit.test.ts`가 250줄을 넘어 나눴다.
 */

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { charWidth, labelFrame, labelIn } from "./overlay-label-test-kit.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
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

  it("강제된 리드 이름표는 틱마다 한 번만 쓴다 — 같은 틱 두 번째 update에서 이름표 DOM 쓰기 0(최종 리뷰 I-B1)", () => {
    overlay = createOverlay(container, { labelMeasure: charWidth });
    const fit = fitView(960, 576);
    const frames = [
      frame({
        key: "a",
        deskId: 0,
        zone: 0,
        label: "office-3d",
        labelFallback: "리드 1",
      }),
      // "ab"는 혼자면 그대로 들어가지만 같은 구역 "a"가 떨어져 강제로 "리드 2".
      frame({
        key: "b",
        deskId: 1,
        zone: 0,
        label: "ab",
        labelFallback: "리드 2",
      }),
    ];
    overlay.update(frames, fit);

    const observer = new MutationObserver(() => {});
    for (const key of ["a", "b"]) {
      observer.observe(labelOf(key), {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
      });
    }
    overlay.update(frames, fit);
    const writes = observer.takeRecords();
    observer.disconnect();

    expect(writes).toHaveLength(0);
    expect(labelOf("b").textContent).toBe("리드 2");
  });
});
