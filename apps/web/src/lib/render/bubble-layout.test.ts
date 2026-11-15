// 말풍선 겹침 피하기 — 설계 §3.8, Task 8 브리프 Step 1.
import { expect, it } from "vitest";
import type { Anchor } from "./overlay-anchor.ts";
import {
  bubbleRank,
  layoutBubbles,
  type BubbleRequest,
} from "./bubble-layout.ts";

const OFFICE_WIDTH = 960;
const MAX_WIDTH = 192;
const WIDTH = 150;
const NONE = new Set<string>();

/** `avoid`는 그대로 돌려준다 — 창 버튼 띠는 이 테스트의 관심사가 아니다. */
function passthroughAvoid(...args: [Anchor, number, number]): number {
  return args[2];
}

function req(over: Partial<BubbleRequest> = {}): BubbleRequest {
  return {
    key: "a",
    rank: 3,
    updatedAt: 0,
    x: 200,
    head: 100,
    width: WIDTH,
    ...over,
  };
}

function layout(
  requests: readonly BubbleRequest[],
  options: {
    shownBefore?: ReadonlySet<string>;
    avoid?: (at: Anchor, width: number, rawHead: number) => number;
  } = {},
): ReadonlyMap<string, { anchor: Anchor; head: number }> {
  return layoutBubbles(requests, {
    officeWidth: OFFICE_WIDTH,
    maxWidth: MAX_WIDTH,
    shownBefore: options.shownBefore ?? NONE,
    avoid: options.avoid ?? passthroughAvoid,
  });
}

it("bubbleRank — 기다림 0, 막힘 1, 리드 working 2, 멤버 working 3, 그 밖 4", () => {
  expect(bubbleRank("waiting", false)).toBe(0);
  expect(bubbleRank("failed", true)).toBe(1);
  expect(bubbleRank("working", true)).toBe(2);
  expect(bubbleRank("working", false)).toBe(3);
  expect(bubbleRank("done", true)).toBe(4);
});

it("같은 순위, x 200(최신)·290 — 첫째는 가운데, 둘째는 오른쪽 펼침(start, x 278)", () => {
  const result = layout([
    req({ key: "a", x: 200, updatedAt: 10 }),
    req({ key: "b", x: 290, updatedAt: 0 }),
  ]);

  expect(result.get("a")?.anchor).toEqual({ x: 200, align: "center" });
  expect(result.get("b")?.anchor).toEqual({ x: 278, align: "start" });
});

it("같은 순위, x 300(최신)·210 — 둘째는 왼쪽 펼침(end, x 222)", () => {
  const result = layout([
    req({ key: "a", x: 300, updatedAt: 10 }),
    req({ key: "b", x: 210, updatedAt: 0 }),
  ]);

  expect(result.get("a")?.anchor).toEqual({ x: 300, align: "center" });
  expect(result.get("b")?.anchor).toEqual({ x: 222, align: "end" });
});

it("같은 순위, x 200·260 — 세 후보 모두 겹쳐 둘째는 숨김", () => {
  const result = layout([
    req({ key: "a", x: 200, updatedAt: 10 }),
    req({ key: "b", x: 260, updatedAt: 10 }),
  ]);

  expect(result.has("a")).toBe(true);
  expect(result.has("b")).toBe(false);
});

it("waiting 둘이 같은 x 300이면 겹쳐도 둘 다 있다(둘째는 ① 자리)", () => {
  const result = layout([
    req({ key: "a", rank: 0, x: 300, updatedAt: 10 }),
    req({ key: "b", rank: 0, x: 300, updatedAt: 0 }),
  ]);

  expect(result.get("a")?.anchor).toEqual({ x: 300, align: "center" });
  expect(result.get("b")?.anchor).toEqual({ x: 300, align: "center" });
});

it("같은 순위·같은 시각이면 shownBefore인 쪽이 남는다", () => {
  const result = layout(
    [
      req({ key: "a", x: 200, updatedAt: 5 }),
      req({ key: "b", x: 260, updatedAt: 5 }),
    ],
    { shownBefore: new Set(["b"]) },
  );

  expect(result.has("b")).toBe(true);
  expect(result.has("a")).toBe(false);
});

it("shownBefore가 updatedAt보다 먼저 — updatedAt이 더 최신이어도 밀린다", () => {
  const result = layout(
    [
      req({ key: "a", x: 200, updatedAt: 999 }),
      req({ key: "b", x: 260, updatedAt: 0 }),
    ],
    { shownBefore: new Set(["b"]) },
  );

  expect(result.has("b")).toBe(true);
  expect(result.has("a")).toBe(false);
});

it("x 5의 ③ 후보(왼쪽 펼침, end)는 상자가 사무실 밖이라 버려진다", () => {
  const result = layout([
    req({ key: "a", x: 200, updatedAt: 10 }),
    req({ key: "b", x: 5, updatedAt: 0 }),
  ]);

  // b는 ①·②도 겹치고, ③은 범위 밖이라 버려져 결국 숨김(waiting이 아니다).
  expect(result.has("a")).toBe(true);
  expect(result.has("b")).toBe(false);
});

it("avoid가 아래로 민 상자끼리 겹치면 겹침으로 셈 — 원래 head가 달라도", () => {
  // a·b는 원래 head(세로 줄)가 멀어 안 겹칠 테지만, avoid(띠 피하기)가 둘 다
  // 같은 자리로 밀어 버리면 가로가 가까운 이 둘은 겹친 것으로 셈해야 한다.
  const pushDown = (...args: [Anchor, number, number]): number => {
    void args;
    return 100;
  };
  const result = layout(
    [
      req({ key: "a", x: 200, head: 40, updatedAt: 10 }),
      req({ key: "b", x: 210, head: 300, updatedAt: 0 }),
    ],
    { avoid: pushDown },
  );

  expect(result.has("a")).toBe(true);
  expect(result.has("b")).toBe(false);
});
