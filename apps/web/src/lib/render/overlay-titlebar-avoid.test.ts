// @vitest-environment jsdom
// 창 버튼 띠와 겹치는 말풍선·이름표를 아래로 미는지 — Ruling 24.
import { afterEach, beforeEach, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { TITLEBAR_AVOID_MARGIN } from "./overlay-titlebar.ts";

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
    x: 404,
    y: 72,
    pose: "stand",
    frame: 0,
    icon: null,
    iconLift: 0,
    look: lookFor("a"),
    deskId: null,
    monitor: null,
    bubble: "회의 중",
    status: "waiting",
    label: "reviewer",
    visible: true,
    roleIcon: "glasses",
    lead: false,
    updatedAt: 0,
    ...over,
  };
}

function transformY(el: HTMLElement): number {
  const match = /, (-?[\d.]+)px\)/.exec(el.style.transform);
  if (match?.[1] === undefined) throw new Error("translate y가 없다");
  return Number(match[1]);
}

function bubbleOf(): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    '[data-key="a"][data-part="bubble"]',
  );
  if (el === null) throw new Error("말풍선이 없다");
  return el;
}

function labelOf(): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    '[data-key="a"][data-part="label"]',
  );
  if (el === null) throw new Error("이름표가 없다");
  return el;
}

// 회의실 슬롯(office-layout.ts meeting: {x:404,y:72}) — CSS 배율 1에서 금지 영역
// (오른쪽 위, 사무실 폭 480 기준 x 388~480, y 0~28)과 겹친다.
const FORBIDDEN = { x: 388, y: 0, width: 92, height: 28 };
const PAST_STRIP = FORBIDDEN.y + FORBIDDEN.height + TITLEBAR_AVOID_MARGIN;

it("겹치면 말풍선이 띠 아래(+ 여백)보다 더 내려간다(상자 높이만큼)", () => {
  overlay.setForbidden(null);
  overlay.update([frame()], 1);
  const baseline = transformY(bubbleOf());

  overlay.setForbidden(FORBIDDEN);
  overlay.update([frame()], 1);
  const pushed = transformY(bubbleOf());

  expect(pushed).toBeGreaterThan(baseline);
  expect(pushed).toBeGreaterThanOrEqual(PAST_STRIP);
});

it("겹치면 이름표 위끝(발밑)이 정확히 띠 아래(+ 여백)로 내려간다", () => {
  // 이름표 글자는 배율 2 미만이면 숨는다(작은 창 규칙) — 배율 2로 겹치는 x를 고른다.
  overlay.setForbidden(FORBIDDEN);
  overlay.update([frame({ x: 200, y: 10 })], 2);

  expect(transformY(labelOf())).toBe(PAST_STRIP);
});

it("안 겹치면(먼 자리) 그대로 — 금지 영역을 줘도 위치가 바뀌지 않는다", () => {
  overlay.setForbidden(null);
  overlay.update([frame({ x: 50, y: 150 })], 1);
  const withoutForbidden = transformY(bubbleOf());

  overlay.setForbidden(FORBIDDEN);
  overlay.update([frame({ x: 50, y: 150 })], 1);
  expect(transformY(bubbleOf())).toBe(withoutForbidden);
});

it("setForbidden을 한 번도 안 부르면(기본 null) 기존 동작 그대로", () => {
  overlay.update([frame()], 1);

  // overlay-anchor 기준 그대로의 위치(밀리지 않음).
  const expectedHead = (72 - 25 - 13) * 1;
  expect(transformY(bubbleOf())).toBe(expectedHead);
});
