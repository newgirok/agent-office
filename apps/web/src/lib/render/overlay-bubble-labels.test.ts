// 말풍선이 이웃 이름표를 피하는 규칙(최종 리뷰 Ruling 7)이 overlay.ts에 실제로 이어졌는지 —
// 보이는 이름표만 장애물이고, 같은 틱을 두 번 돌려도 같은 자리(이름표 상자는 재사용).
// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { TAIL_INSET } from "./overlay-anchor.ts";
import { footPoint } from "./overlay-points.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { createTextMeasurer } from "./text-measure.ts";
import { fitView } from "./view-fit.ts";

const big = fitView(960, 576);
const BUBBLE_WIDTH = 150;

let container: HTMLDivElement;
let overlay: Overlay;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  overlay = createOverlay(container, {
    measure: createTextMeasurer(() => BUBBLE_WIDTH),
    labelMeasure: (text) => Array.from(text).length * 6,
  });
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
    pose: "sit-type",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: 0,
    zone: 0,
    monitor: "text",
    bubble: "",
    status: "working",
    label: "문서",
    folder: "app",
    visible: true,
    roleIcon: "hammer",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}

const speaker = frame({ key: "a", bubble: "auth.ts 읽는 중" });

function bubble(key: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="bubble"]`,
  );
  if (el === null) throw new Error(`${key} 말풍선이 없다`);
  return el;
}

/** a 혼자일 때 말풍선 기준점(x = 주인 x, y = 말풍선 아래끝) — 머리 위 아이콘 자리만큼
 * 머리 점보다 위라 DOM에서 읽는다. */
function aloneAnchor(): { x: number; y: number } {
  overlay.update([speaker], big);
  const match = /translate\((-?\d+)px, (-?\d+)px\)/.exec(
    bubble("a").style.transform,
  );
  if (match === null) throw new Error("말풍선 위치를 못 읽었다");
  return { x: Number(match[1]), y: Number(match[2]) };
}

/** 이름표(발 점 기준)가 a 말풍선 ①(가운데, x ±75·아래끝에서 위로 22px) 상자의 왼쪽 부분에
 * 드는 이웃 자리 — ②(오른쪽 펼침, x − TAIL_INSET부터)는 안 덮는 곳. 투영을 손으로 풀지
 * 않고 바닥 격자에서 찾는다. */
function neighborUnderLeftOfBubble(at: {
  x: number;
  y: number;
}): CharacterFrame {
  for (let x = 0; x <= 300; x += 1) {
    for (let y = 0; y <= 300; y += 1) {
      const foot = footPoint(frame({ x, y }), big);
      const dx = foot.x - at.x;
      const dy = foot.y - at.y;
      if (dx >= -60 && dx <= -45 && dy >= -16 && dy <= -10) {
        return frame({ key: "b", x, y });
      }
    }
  }
  throw new Error("말풍선 왼쪽 아래 이웃 자리를 못 찾았다");
}

it("이웃 이름표가 보이면 a 말풍선이 ①(가운데) 대신 ②(오른쪽 펼침)로 비킨다", () => {
  const at = aloneAnchor();
  overlay.update([speaker, neighborUnderLeftOfBubble(at)], big);

  expect(bubble("a").hidden).toBe(false);
  expect(bubble("a").style.transform).toBe(
    `translate(${at.x - TAIL_INSET}px, ${at.y}px)`,
  );
});

it("같은 자리라도 이웃 이름표가 숨으면(빈 이름) 장애물이 아니라 ①(가운데) 그대로", () => {
  const at = aloneAnchor();
  const neighbor = { ...neighborUnderLeftOfBubble(at), label: "" };
  overlay.update([speaker, neighbor], big);

  expect(bubble("a").style.transform).toBe(`translate(${at.x}px, ${at.y}px)`);
});

it("같은 틱을 두 번 돌려도 같은 자리 — 이름표 상자를 다시 채워 써도 값이 어긋나지 않는다", () => {
  const frames = [speaker, neighborUnderLeftOfBubble(aloneAnchor())];
  overlay.update(frames, big);
  const first = bubble("a").style.transform;
  overlay.update(frames, big);

  expect(bubble("a").style.transform).toBe(first);
});
