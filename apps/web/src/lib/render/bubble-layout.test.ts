// 말풍선 겹침 피하기 — 설계 §3.8, Task 8 브리프 Step 1.
import { expect, it } from "vitest";
import type { Anchor } from "./overlay-anchor.ts";
import {
  boxFromAnchor,
  bubbleBoxHeight,
  bubbleRank,
  layoutBubbles,
  MIN_BUBBLE_GAP_PX,
  type BubbleRequest,
} from "./bubble-layout.ts";

const OFFICE_WIDTH = 960;
const MAX_WIDTH = 192;
const WIDTH = 150;
const NONE = new Set<string>();

function req(over: Partial<BubbleRequest> = {}): BubbleRequest {
  return {
    key: "a",
    rank: 3,
    updatedAt: 0,
    x: 200,
    head: 100,
    width: WIDTH,
    height: bubbleBoxHeight("working"),
    ...over,
  };
}

function layout(
  requests: readonly BubbleRequest[],
  options: { shownBefore?: ReadonlySet<string>; forceWaiting?: boolean } = {},
): ReadonlyMap<string, { anchor: Anchor; head: number }> {
  return layoutBubbles(requests, {
    officeWidth: OFFICE_WIDTH,
    maxWidth: MAX_WIDTH,
    shownBefore: options.shownBefore ?? NONE,
    labels: [],
    forceWaiting: options.forceWaiting ?? true,
  });
}

it("bubbleRank — 기다림 0, 막힘 1, 리드 working 2, 멤버 working 3, 그 밖 4", () => {
  expect(bubbleRank("waiting", false)).toBe(0);
  expect(bubbleRank("failed", true)).toBe(1);
  expect(bubbleRank("working", true)).toBe(2);
  expect(bubbleRank("working", false)).toBe(3);
  expect(bubbleRank("done", true)).toBe(4);
});

it("같은 순위, x 200(최신)·295 — 첫째는 가운데, 둘째는 오른쪽 펼침(start, x 283, 최소 간격 4px 띄워)", () => {
  const result = layout([
    req({ key: "a", x: 200, updatedAt: 10 }),
    req({ key: "b", x: 295, updatedAt: 0 }),
  ]);

  expect(result.get("a")?.anchor).toEqual({ x: 200, align: "center" });
  expect(result.get("b")?.anchor).toEqual({ x: 283, align: "start" });
});

it("같은 순위, x 300(최신)·205 — 둘째는 왼쪽 펼침(end, x 217, 최소 간격 4px 띄워)", () => {
  const result = layout([
    req({ key: "a", x: 300, updatedAt: 10 }),
    req({ key: "b", x: 205, updatedAt: 0 }),
  ]);

  expect(result.get("a")?.anchor).toEqual({ x: 300, align: "center" });
  expect(result.get("b")?.anchor).toEqual({ x: 217, align: "end" });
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

it("waiting 둘이 같은 x — forceWaiting true면 2개, false(작은 창)면 순서상 앞 것 1개", () => {
  const requests = [
    req({ key: "a", rank: 0, x: 300, updatedAt: 10 }),
    req({ key: "b", rank: 0, x: 300, updatedAt: 0 }),
  ];

  expect(layout(requests, { forceWaiting: true }).size).toBe(2);
  const result = layout(requests, { forceWaiting: false });
  expect([...result.keys()]).toEqual(["a"]);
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

it("bubbleBoxHeight — 줄 16 + 패딩 2×2 + 테두리, 상태 테두리(2px)면 24, 아니면 22", () => {
  expect(bubbleBoxHeight("working")).toBe(22);
  expect(bubbleBoxHeight("idle")).toBe(22);
  for (const status of ["waiting", "failed", "done"] as const) {
    expect(bubbleBoxHeight(status)).toBe(24);
  }
});

it("2px 테두리 말풍선 둘이 22px 간격이면 겹침 — 작은 창(forceWaiting false)에서 뒤 기다림은 숨긴다", () => {
  const height = bubbleBoxHeight("waiting");
  const result = layout(
    [
      req({ key: "a", rank: 0, head: 100, height }),
      req({ key: "b", rank: 0, head: 122, height }),
    ],
    { forceWaiting: false },
  );

  expect([...result.keys()]).toEqual(["a"]);
});

it("1px 테두리 말풍선 둘 — 세로로 최소 간격(4px)만큼만 떨어지면 둘 다 가운데(Task B5)", () => {
  const height = bubbleBoxHeight("working");
  const result = layout([
    req({ key: "a", head: 100 }),
    req({ key: "b", head: 100 + height + MIN_BUBBLE_GAP_PX }),
  ]);

  expect(result.get("a")?.anchor.align).toBe("center");
  expect(result.get("b")?.anchor.align).toBe("center");
});

it("1px 테두리 말풍선 둘이 맞닿기만(간격 0, 최소 간격 미만) — 같은 x라 옆으로 못 피해 뒤는 숨김(Task B5, ?demo=all 2px 간격 재현)", () => {
  const result = layout([
    req({ key: "a", head: 100 }),
    req({ key: "b", head: 122 }),
  ]);

  expect(result.get("a")?.anchor.align).toBe("center");
  expect(result.has("b")).toBe(false);
});
