// 말풍선 겹침 피하기가 overlay.ts에 실제로 이어졌는지 — Task 8 브리프 Step 1.
// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { createOverlay } from "./overlay.ts";
import { headPoint } from "./overlay-points.ts";
import { createTextMeasurer } from "./text-measure.ts";
import { fitView } from "./view-fit.ts";

const big = fitView(960, 576);
const small = fitView(480, 288);

let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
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
    bubble: "글",
    status: "working",
    label: "구현",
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

function bubbleHidden(key: string) {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="bubble"]`,
  );
  if (el === null) throw new Error(`${key} 말풍선이 없다`);
  return el.hidden;
}

it("같은 프레임으로 update 10번 — raw measure는 글 수만큼만 불린다", () => {
  const raw = vi.fn(() => 80);
  const overlay = createOverlay(container, {
    measure: createTextMeasurer(raw),
  });
  const frames = [
    frame({ key: "a", bubble: "하나" }),
    frame({ key: "b", bubble: "둘" }),
  ];

  for (let i = 0; i < 10; i++) overlay.update(frames, big);

  expect(raw).toHaveBeenCalledTimes(2);
  overlay.destroy();
});

it("960×576, 이웃(x 100·104) 둘 다 working이면 말풍선 하나는 숨긴다", () => {
  const overlay = createOverlay(container, {
    measure: createTextMeasurer(() => 150),
  });

  overlay.update(
    [frame({ key: "a", x: 100, y: 90 }), frame({ key: "b", x: 104, y: 90 })],
    big,
  );

  expect(bubbleHidden("a")).toBe(false);
  expect(bubbleHidden("b")).toBe(true);
  overlay.destroy();
});

it("waiting과 working이 같은 자리면 waiting이 보이고 working은 숨는다", () => {
  const overlay = createOverlay(container, {
    measure: createTextMeasurer(() => 150),
  });

  overlay.update(
    [
      frame({ key: "w", status: "waiting", x: 100, y: 90 }),
      frame({ key: "k", status: "working", x: 100, y: 90 }),
    ],
    big,
  );

  expect(bubbleHidden("w")).toBe(false);
  expect(bubbleHidden("k")).toBe(true);
  overlay.destroy();
});

it("퇴장 중(leaving) 프레임은 말풍선이 숨고 이름표는 보인다", () => {
  const overlay = createOverlay(container, {
    measure: createTextMeasurer(() => 150),
  });

  overlay.update([frame({ key: "a", bubble: "글", leaving: true })], big);

  expect(bubbleHidden("a")).toBe(true);
  const label = container.querySelector<HTMLElement>(
    '[data-key="a"][data-part="label"]',
  );
  if (label === null) throw new Error("이름표가 없다");
  expect(label.hidden).toBe(false);
  overlay.destroy();
});

it("작은 창이면 working은 후보에도 안 들어가 waiting이 ① 자리를 그대로 쓴다", () => {
  const overlay = createOverlay(container, {
    measure: createTextMeasurer(() => 150),
  });

  overlay.update(
    [
      frame({ key: "w", status: "waiting", x: 100, y: 90 }),
      frame({ key: "k", status: "working", x: 100, y: 90 }),
    ],
    small,
  );

  const bubble = container.querySelector<HTMLElement>(
    '[data-key="w"][data-part="bubble"]',
  );
  if (bubble === null) throw new Error("waiting 말풍선이 없다");
  expect(bubble.hidden).toBe(false);
  expect(bubble.style.transform).toContain(
    `${headPoint(frame({ x: 100 }), small).x}px`,
  );
  expect(bubbleHidden("k")).toBe(true);
  overlay.destroy();
});
