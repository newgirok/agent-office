// @vitest-environment jsdom
// 이름표 왼쪽 띠 — 책상의 구역 색(설계 §2.3). zoneOfDesk는 team-colors.test.ts가 본다.
import { afterEach, beforeEach, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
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

it("deskId 7(구역 1)이면 이름표에 team1 클래스가 붙는다", () => {
  overlay.update([frame({ deskId: 7 })], big);
  expect(labelOf().classList.contains(cls("team1"))).toBe(true);
});

it("deskId가 null이면 team 클래스가 없다(기본 진갈 띠)", () => {
  overlay.update([frame({ deskId: null })], big);
  expect(labelOf().classList.contains(cls("team0"))).toBe(false);
  expect(labelOf().classList.contains(cls("team1"))).toBe(false);
  expect(labelOf().classList.contains(cls("team2"))).toBe(false);
  expect(labelOf().classList.contains(cls("team3"))).toBe(false);
});

it("기다림 + deskId 0(구역 0)이면 waiting과 team0이 함께 붙는다", () => {
  overlay.update([frame({ deskId: 0, status: "waiting" })], big);
  expect(labelOf().classList.contains(cls("waiting"))).toBe(true);
  expect(labelOf().classList.contains(cls("team0"))).toBe(true);
});
