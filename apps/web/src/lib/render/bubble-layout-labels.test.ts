// 말풍선이 이웃 이름표를 덮지 않게(최종 리뷰 Ruling 7) — 보이는 이름표 상자를 다른
// 말풍선과 같은 장애물로 본다(같은 후보 순서·`MIN_BUBBLE_GAP_PX`). 억지로 두는 기다림은
// 그대로 겹칠 수 있다. `bubble-layout.test.ts`가 200줄이라 나눴다.
import { expect, it } from "vitest";
import {
  bubbleBoxHeight,
  layoutBubbles,
  MIN_BUBBLE_GAP_PX,
  type BubbleRequest,
  type LabelObstacle,
} from "./bubble-layout.ts";

const OFFICE_WIDTH = 960;

function req(over: Partial<BubbleRequest> = {}): BubbleRequest {
  return {
    key: "a",
    rank: 3,
    updatedAt: 0,
    x: 200,
    head: 100,
    width: 150,
    height: bubbleBoxHeight("working"),
    ...over,
  };
}

function layout(
  requests: readonly BubbleRequest[],
  labels: readonly LabelObstacle[],
  forceWaiting = true,
): ReturnType<typeof layoutBubbles> {
  return layoutBubbles(requests, {
    officeWidth: OFFICE_WIDTH,
    maxWidth: 192,
    shownBefore: new Set(),
    forceWaiting,
    labels,
  });
}

// 말풍선 ①(가운데)은 x 125~275·y 78~100, ②(오른쪽 펼침)는 x 188~338.
// 이 이름표(x 130~160)는 ①만 덮는다.
const LEFT_LABEL: LabelObstacle = {
  key: "z",
  x: 130,
  y: 86,
  width: 30,
  height: 16,
};

it("이웃 이름표를 덮는 ① 대신 ②(오른쪽 펼침)를 고른다", () => {
  const result = layout([req()], [LEFT_LABEL]);
  expect(result.get("a")?.anchor).toEqual({ x: 188, align: "start" });
});

it("이름표가 없으면 그대로 ①(가운데)", () => {
  const result = layout([req()], []);
  expect(result.get("a")?.anchor).toEqual({ x: 200, align: "center" });
});

it("이름표와 최소 간격(4px) 미만이어도 그 후보를 버린다 — 말풍선끼리와 같은 규칙", () => {
  // ②의 왼끝(188)에서 최소 간격 안쪽(3px)까지 오는 이름표 — ①·②를 막고 ③(x 87~212)도 덮는다.
  const near: LabelObstacle = {
    key: "z",
    x: 188 - (MIN_BUBBLE_GAP_PX - 1) - 10,
    y: 86,
    width: 10,
    height: 16,
  };
  const result = layout([req()], [near]);
  expect(result.has("a")).toBe(false);
});

it("세 후보 모두 이웃 이름표를 덮으면(주인 바로 아래 이름표) 일하는 말풍선은 숨긴다", () => {
  const under: LabelObstacle = {
    key: "z",
    x: 195,
    y: 86,
    width: 10,
    height: 16,
  };
  const result = layout([req()], [under]);
  expect(result.has("a")).toBe(false);
});

it("억지로 두는 기다림은 이름표를 덮어도 ① 자리에 남는다(forceWaiting)", () => {
  const under: LabelObstacle = {
    key: "z",
    x: 195,
    y: 86,
    width: 10,
    height: 16,
  };
  const waiting = req({ rank: 0, height: bubbleBoxHeight("waiting") });
  expect(layout([waiting], [under]).get("a")?.anchor).toEqual({
    x: 200,
    align: "center",
  });
  // 작은 창(forceWaiting false)이면 다른 순위처럼 뺀다.
  expect(layout([waiting], [under], false).has("a")).toBe(false);
});

it("주인 자신의 이름표는 장애물이 아니다", () => {
  const own: LabelObstacle = { ...LEFT_LABEL, key: "a" };
  const result = layout([req()], [own]);
  expect(result.get("a")?.anchor).toEqual({ x: 200, align: "center" });
});

it("이름표에 밀린 말풍선이 순위대로 다른 말풍선과도 겹치지 않는 자리를 찾는다", () => {
  // a(먼저)는 이름표 때문에 ②(x 188~338)로, b는 그 상자와 겹치는 ①(x 325~475) 대신 ②로.
  const result = layout(
    [
      req({ key: "a", updatedAt: 10 }),
      req({ key: "b", x: 400, head: 100, updatedAt: 0 }),
    ],
    [LEFT_LABEL],
  );
  expect(result.get("a")?.anchor).toEqual({ x: 188, align: "start" });
  expect(result.get("b")?.anchor).toEqual({ x: 388, align: "start" });
});

it("막힘은 이름표를 피할 자리가 없으면 이름표 검사만 풀어 보인다(Ruling 8) — 같은 조건 일함은 숨김", () => {
  const under: LabelObstacle = {
    key: "z",
    x: 195,
    y: 86,
    width: 10,
    height: 16,
  };
  const failed = req({ rank: 1, height: bubbleBoxHeight("failed") });
  expect(layout([failed], [under]).get("a")?.anchor).toEqual({
    x: 200,
    align: "center",
  });
  expect(layout([req()], [under]).has("a")).toBe(false);
});

it("막힘도 말풍선끼리 겹침 규칙은 그대로 — 앞 말풍선과 세 후보가 다 겹치면 숨는다(억지로 두지 않음)", () => {
  const under: LabelObstacle = {
    key: "z",
    x: 195,
    y: 86,
    width: 10,
    height: 16,
  };
  const waiting = req({
    key: "w",
    rank: 0,
    height: bubbleBoxHeight("waiting"),
  });
  const failed = req({ rank: 1, height: bubbleBoxHeight("failed") });
  const result = layout([waiting, failed], [under]);
  expect(result.has("w")).toBe(true);
  expect(result.has("a")).toBe(false);
});
