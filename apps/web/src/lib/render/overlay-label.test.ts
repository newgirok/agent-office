// @vitest-environment jsdom
// 이름표 전용 — 왼쪽 정렬 고정·작은 창 숨김(설계 §3.2). 말풍선 쪽 동작은
// overlay.test.ts, 가장자리 정렬은 overlay-anchor.test.ts에 있다.
import { afterEach, beforeEach, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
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
    pose: "sit-type",
    frame: 0,
    icon: null,
    iconLift: 0,
    look: lookFor("a"),
    deskId: 0,
    monitor: "text",
    bubble: "",
    status: "working",
    label: "app",
    visible: true,
    roleIcon: "ring",
    lead: false,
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

it("이름표는 왼쪽 정렬 고정, textContent === label, 자식 없음(S5), 1.5배면 숨김", () => {
  overlay.update([frame({ label: "<i>x</i>" })], 2);

  expect(labelOf().textContent).toBe("<i>x</i>");
  expect(labelOf().children).toHaveLength(0);
  expect(labelOf().style.transform).toContain(`${98 * 2}px`);
  expect(labelOf().style.maxWidth).toBe("56px");
  expect(labelOf().classList.contains(cls("alignStart"))).toBe(true);
  overlay.update([frame()], 1.5);
  expect(labelOf().hidden).toBe(true);
});
