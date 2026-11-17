// @vitest-environment jsdom
// 이름표 전용 — 왼쪽 정렬 고정·작은 창 숨김(설계 §3.2). 말풍선 쪽 동작은
// overlay.test.ts, 가장자리 정렬은 overlay-anchor.test.ts에 있다.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { footPoint } from "./overlay-points.ts";
import styles from "./overlay.module.css";
import { fitView } from "./view-fit.ts";

const big = fitView(960, 576);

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
    pose: "sit-type",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: 0,
    zone: 0,
    monitor: "text",
    bubble: "",
    status: "working",
    label: "app",
    folder: "app",
    visible: true,
    roleIcon: "ring",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}

function labelOf(): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    '[data-key="a"][data-part="label"]',
  );
  if (el === null) throw new Error("이름표가 없다");
  return el;
}

it("이름표는 왼쪽 정렬 고정, textContent === label, 자식 없음(S5), 작은 창이면 숨김", () => {
  overlay.update([frame({ label: "<i>x</i>" })], big);

  expect(labelOf().textContent).toBe("<i>x</i>");
  expect(labelOf().children).toHaveLength(0);
  const foot = footPoint(frame(), big);
  expect(labelOf().style.transform).toContain(
    `${Math.round(foot.x - 2 * big.logicalScale)}px`,
  );
  expect(labelOf().style.maxWidth).toBe(
    `${Math.round(28 * big.logicalScale)}px`,
  );
  expect(labelOf().classList.contains(cls("alignStart"))).toBe(true);
  overlay.update([frame()], fitView(700, 420));
  expect(labelOf().hidden).toBe(true);
});

it("Task B3 — 같은 프레임을 두 번 update해도 aria-label을 다시 쓰지 않는다(매 틱 새로 만들지 않음)", () => {
  overlay.update([frame()], big);
  const spy = vi.spyOn(labelOf(), "setAttribute");

  overlay.update([frame()], big);

  expect(spy).not.toHaveBeenCalled();
});
