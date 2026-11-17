// 막힘 말풍선 글·칠·순서, 작은 창 기다림 겹침 — 설계 §2.2·§2.6, Task 13 브리프 Step 1.
// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import styles from "./overlay.module.css";
import { createTextMeasurer } from "./text-measure.ts";
import { fitView } from "./view-fit.ts";

const big = fitView(960, 576);
const small = fitView(480, 288);

let container: HTMLDivElement;
let overlay: Overlay;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  overlay = createOverlay(container, {
    measure: createTextMeasurer(() => 150),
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

function part(key: string, name: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="${name}"]`,
  );
  if (el === null) throw new Error(`${key} ${name}이 없다`);
  return el;
}

it("막힘 — 사람 말·빨간 칠 클래스·z-index 999, 기다림 1000, 일하는 중 x + y", () => {
  overlay.update(
    [
      frame({ key: "f", status: "failed", bubble: "막힘: rate_limit", x: 50 }),
      frame({ key: "w", status: "waiting", bubble: "답을 기다림", x: 250 }),
      frame({ key: "k", status: "working", x: 450.4, y: 90 }),
    ],
    big,
  );

  const failed = part("f", "bubble");
  expect(failed.hidden).toBe(false);
  expect(failed.textContent).toBe("막혔어요 · 사용량 한도");
  expect(failed.className.split(" ")).toContain(styles.failed);
  expect(failed.style.zIndex).toBe("999");
  expect(part("f", "tail").className.split(" ")).toContain(styles.failed);
  expect(part("w", "bubble").style.zIndex).toBe("1000");
  expect(part("k", "bubble").style.zIndex).toBe(String(Math.round(450.4 + 90)));
});

/** 같은 줄 이웃 책상(x 차이 40 논리 px) 기다림 둘 — 머리 위 "!" 아이콘을 든다. */
const neighbours = [
  frame({ key: "p", status: "waiting", icon: "alert", x: 200, updatedAt: 10 }),
  frame({ key: "q", status: "waiting", icon: "alert", x: 240, updatedAt: 0 }),
];

it("작은 창 — 겹치는 기다림 말풍선은 하나만, 머리 위 '!'는 둘 다", () => {
  overlay.update(neighbours, small);

  expect(part("p", "bubble").hidden).toBe(false);
  expect(part("q", "bubble").hidden).toBe(true);
  for (const key of ["p", "q"]) {
    const icon = part(key, "icon");
    expect(icon.hidden).toBe(false);
    expect(icon.querySelector("svg")).not.toBeNull();
  }
});

it("큰 창 — 겹치는 기다림 말풍선도 둘 다 보인다(지금 규칙 그대로)", () => {
  overlay.update(neighbours, big);

  expect(part("p", "bubble").hidden).toBe(false);
  expect(part("q", "bubble").hidden).toBe(false);
});
