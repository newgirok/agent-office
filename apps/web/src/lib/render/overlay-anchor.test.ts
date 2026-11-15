// @vitest-environment jsdom
// 가장자리 정렬·꼬리 — 말풍선·이름표가 사무실 밖으로 나가지 않으면서 주인 바로 위에.
import { afterEach, beforeEach, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import type { CharacterFrame } from "./director.ts";
import { OFFICE_WIDTH } from "./office-layout.ts";
import {
  BUBBLE_MAX_WIDTH,
  LABEL_MAX_WIDTH,
  createOverlay,
  type Overlay,
} from "./overlay.ts";
import styles from "./overlay.module.css";

function cls(name: string): string {
  return styles[name] ?? "없음";
}

let container: HTMLDivElement;
let overlay: Overlay;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  overlay = createOverlay(container);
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
    frame: 0,
    icon: null,
    iconLift: 0,
    look: lookFor("a"),
    deskId: null,
    monitor: null,
    bubble: "검색 중",
    status: "working",
    label: "Explore",
    visible: true,
    ...over,
  };
}

function part(name: string, key = "a"): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="${name}"]`,
  );
  if (el === null) throw new Error(`${key} ${name}가 없다`);
  return el;
}

const bubbleOf = (key = "a"): HTMLElement => part("bubble", key);
const labelOf = (key = "a"): HTMLElement => part("label", key);
const tailOf = (key = "a"): HTMLElement => part("tail", key);

/** transform의 첫 translate x(px) — 정렬에 따라 왼쪽 끝·가운데·오른쪽 끝. */
function anchorX(el: HTMLElement): number {
  const match = /translate\((-?[\d.]+)px/.exec(el.style.transform);
  if (match?.[1] === undefined) throw new Error("translate x가 없다");
  return Number(match[1]);
}

function alignOf(el: HTMLElement): string {
  const names = ["alignStart", "alignCenter", "alignEnd"] as const;
  const found = names.filter((name) => el.classList.contains(cls(name)));
  return found.join(",");
}

// 1배율(CSS 배율 1)은 작은 창 규칙(§3.7)이 걸려 기다림·막힘만 보이므로,
// 여기서는 status: "waiting"으로 말풍선을 보이게 하고 정렬만 검사한다.
it("1배율 왼쪽 끝(x=17) — 왼쪽 정렬, 왼쪽 끝이 주인 바로 왼쪽(0 ≤ 왼쪽 ≤ x)", () => {
  overlay.update([frame({ x: 17, status: "waiting" })], 1);

  expect(alignOf(bubbleOf())).toBe("alignStart");
  expect(anchorX(bubbleOf())).toBeGreaterThanOrEqual(0);
  expect(anchorX(bubbleOf())).toBeLessThanOrEqual(17);
  expect(17 - anchorX(bubbleOf())).toBeLessThan(BUBBLE_MAX_WIDTH / 2);
  expect(alignOf(labelOf())).toBe("alignStart");
  expect(anchorX(labelOf())).toBeGreaterThanOrEqual(0);
  expect(anchorX(labelOf())).toBeLessThanOrEqual(17);
  // 작은 창 최대 폭 = min(192, 480×0.3) = 144.
  expect(bubbleOf().style.maxWidth).toBe("144px");
  expect(labelOf().style.maxWidth).toBe(`${LABEL_MAX_WIDTH}px`);
});

it("1배율 오른쪽 끝(x=460) — 오른쪽 정렬, x ≤ 오른쪽 끝 ≤ 사무실 폭", () => {
  overlay.update([frame({ x: 460, status: "waiting" })], 1);

  expect(alignOf(bubbleOf())).toBe("alignEnd");
  expect(anchorX(bubbleOf())).toBeLessThanOrEqual(OFFICE_WIDTH);
  expect(anchorX(bubbleOf())).toBeGreaterThanOrEqual(460);
  expect(alignOf(labelOf())).toBe("alignEnd");
  expect(anchorX(labelOf())).toBeLessThanOrEqual(OFFICE_WIDTH);
  expect(anchorX(labelOf())).toBeGreaterThanOrEqual(460);
});

it("1배율 가운데(x=160) — 가운데 정렬, 기준점이 주인 x", () => {
  overlay.update([frame({ x: 160, status: "waiting" })], 1);

  expect(alignOf(bubbleOf())).toBe("alignCenter");
  expect(anchorX(bubbleOf())).toBe(160);
  expect(alignOf(labelOf())).toBe("alignCenter");
  expect(anchorX(labelOf())).toBe(160);
});

it("3배율 x=17 — 화면 x 51: 말풍선(반폭 96)은 왼쪽, 이름표(반폭 50)는 가운데", () => {
  overlay.update([frame({ x: 17 })], 3);

  expect(51 < BUBBLE_MAX_WIDTH / 2).toBe(true);
  expect(alignOf(bubbleOf())).toBe("alignStart");
  expect(anchorX(bubbleOf())).toBeLessThanOrEqual(51);
  expect(alignOf(labelOf())).toBe("alignCenter");
  expect(anchorX(labelOf())).toBe(51);
});

it("꼬리는 정렬과 상관없이 주인 머리 위(화면 x)에 있고, 말풍선과 함께 숨는다", () => {
  overlay.update([frame({ key: "l", x: 17 }), frame({ key: "r", x: 300 })], 2);

  expect(anchorX(tailOf("l"))).toBe(34);
  expect(anchorX(tailOf("r"))).toBe(600);
  expect(tailOf("l").children).toHaveLength(0);

  overlay.update([frame({ key: "l", x: 17, bubble: "" })], 2);
  expect(tailOf("l").hidden).toBe(true);
  expect(container.querySelector('[data-key="r"]')).toBeNull();
});
