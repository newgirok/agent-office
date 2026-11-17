// @vitest-environment jsdom
// 가장자리 정렬·꼬리 — 말풍선이 사무실 밖으로 나가지 않으면서 주인 바로 위에.
// 이름표는 늘 왼쪽 정렬(§3.2)이라 가장자리 고리가 필요 없다 — overlay.test.ts.
import { afterEach, beforeEach, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { BUBBLE_MAX_WIDTH, createOverlay, type Overlay } from "./overlay.ts";
import { headPoint } from "./overlay-points.ts";
import styles from "./overlay.module.css";
import { fitView } from "./view-fit.ts";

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
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: null,
    zone: null,
    monitor: null,
    bubble: "검색 중",
    status: "working",
    label: "Explore",
    folder: "app",
    visible: true,
    roleIcon: "compass",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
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

const small = fitView(480, 288);
const big = fitView(960, 576);
/** 화면 왼쪽 끝 = 방 남서 모서리, 오른쪽 끝 = 북동 모서리(카메라가 남동에서 본다). */
const WEST = { x: 10, y: 270 };
const EAST = { x: 470, y: 10 };

// 작은 창은 기다림·막힘만 보이므로(§3.7), 여기서는 status: "waiting"으로 말풍선을
// 보이게 하고 정렬만 검사한다. 기준은 머리 위 투영 점 x.
it("작은 창 왼쪽 끝 — 왼쪽 정렬, 왼쪽 끝이 주인 바로 왼쪽(0 ≤ 왼쪽 ≤ x)", () => {
  const f = frame({ ...WEST, status: "waiting" });
  overlay.update([f], small);
  const x = headPoint(f, small).x;

  expect(x).toBeLessThan(144 / 2);
  expect(alignOf(bubbleOf())).toBe("alignStart");
  expect(anchorX(bubbleOf())).toBeGreaterThanOrEqual(0);
  expect(anchorX(bubbleOf())).toBeLessThanOrEqual(x);
  expect(x - anchorX(bubbleOf())).toBeLessThan(BUBBLE_MAX_WIDTH / 2);
  // 작은 창 최대 폭 = min(192, 480×0.3) = 144.
  expect(bubbleOf().style.maxWidth).toBe("144px");
});

it("작은 창 오른쪽 끝 — 오른쪽 정렬, x ≤ 오른쪽 끝 ≤ 사무실 폭", () => {
  const f = frame({ ...EAST, status: "waiting" });
  overlay.update([f], small);
  const x = headPoint(f, small).x;

  expect(small.cssWidth - x).toBeLessThan(144 / 2);
  expect(alignOf(bubbleOf())).toBe("alignEnd");
  expect(anchorX(bubbleOf())).toBeLessThanOrEqual(small.cssWidth);
  expect(anchorX(bubbleOf())).toBeGreaterThanOrEqual(x);
});

it("작은 창 가운데 — 가운데 정렬, 기준점이 주인 머리 위 x", () => {
  const f = frame({ x: 240, y: 144, status: "waiting" });
  overlay.update([f], small);

  expect(alignOf(bubbleOf())).toBe("alignCenter");
  expect(anchorX(bubbleOf())).toBe(headPoint(f, small).x);
});

it("960×576 왼쪽 끝 — 말풍선(반폭 96)은 왼쪽 정렬", () => {
  const f = frame(WEST);
  overlay.update([f], big);
  const x = headPoint(f, big).x;

  expect(x < BUBBLE_MAX_WIDTH / 2).toBe(true);
  expect(alignOf(bubbleOf())).toBe("alignStart");
  expect(anchorX(bubbleOf())).toBeLessThanOrEqual(x);
});

it("꼬리는 정렬과 상관없이 주인 머리 위(화면 x)에 있고, 말풍선과 함께 숨는다", () => {
  const l = frame({ key: "l", ...WEST });
  const r = frame({ key: "r", x: 300, y: 90 });
  overlay.update([l, r], big);

  expect(anchorX(tailOf("l"))).toBe(headPoint(l, big).x);
  expect(anchorX(tailOf("r"))).toBe(headPoint(r, big).x);
  expect(tailOf("l").children).toHaveLength(0);

  overlay.update([{ ...l, bubble: "" }], big);
  expect(tailOf("l").hidden).toBe(true);
  expect(container.querySelector('[data-key="r"]')).toBeNull();
});
