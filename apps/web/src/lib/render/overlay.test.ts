// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import styles from "./overlay.module.css";
import { iconOrigin } from "./scene-plan.ts";
import { ICON_SPRITES } from "./sprites/character-sprites.ts";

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
    bubble: "auth.ts 읽는 중",
    status: "working",
    label: "app",
    visible: true,
    roleIcon: "ring",
    lead: false,
    updatedAt: 0,
    ...over,
  };
}

function bubbleOf(key = "a"): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="bubble"]`,
  );
  if (el === null) throw new Error(`${key} 말풍선이 없다`);
  return el;
}

function labelOf(key = "a"): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="label"]`,
  );
  if (el === null) throw new Error(`${key} 이름표가 없다`);
  return el;
}

it("말풍선 글을 textContent로 적고, 위치는 논리 좌표 × 배율", () => {
  overlay.update([frame()], 3);

  const bubble = bubbleOf();
  expect(bubble.textContent).toBe("auth.ts 읽는 중");
  expect(bubble.style.transform).toContain(`${100 * 3}px`);
  expect(bubble.hidden).toBe(false);
});

it("말풍선의 <b>x</b>는 글자 그대로 — 자식 요소가 생기지 않는다(S5)", () => {
  overlay.update([frame({ bubble: "<b>x</b>" })], 2);

  const bubble = bubbleOf();
  expect(bubble.textContent).toBe("<b>x</b>");
  expect(bubble.children).toHaveLength(0);
  expect(container.querySelector("b")).toBeNull();
});

it("빈 말풍선은 숨긴다", () => {
  overlay.update([frame({ bubble: "" })], 2);

  expect(bubbleOf().hidden).toBe(true);
  expect(labelOf().hidden).toBe(false);
});

it("빈 말풍선이라도 막힘은 '막혔어요', 기다림은 '기다리는 중'을 보인다", () => {
  overlay.update(
    [
      frame({ key: "f", status: "failed", bubble: "" }),
      frame({ key: "w", status: "waiting", bubble: "" }),
      frame({ key: "d", status: "done", bubble: "" }),
    ],
    2,
  );

  expect(bubbleOf("f").hidden).toBe(false);
  expect(bubbleOf("f").textContent).toBe("막혔어요");
  expect(bubbleOf("w").hidden).toBe(false);
  expect(bubbleOf("w").textContent).toBe("기다리는 중");
  expect(bubbleOf("d").hidden).toBe(true);
});

it("글이 있으면 기본 문구 대신 그 글을 보인다", () => {
  overlay.update([frame({ status: "waiting", bubble: "권한 요청" })], 2);

  expect(bubbleOf().textContent).toBe("권한 요청");
});

it("기다림은 말풍선·꼬리·이름표 모두 기다림 클래스(노랑 채움)", () => {
  overlay.update([frame({ status: "waiting" })], 2);

  const tail = container.querySelector<HTMLElement>('[data-part="tail"]');
  expect(bubbleOf().classList.contains(cls("waiting"))).toBe(true);
  expect(tail?.classList.contains(cls("waiting"))).toBe(true);
  expect(labelOf().classList.contains(cls("waiting"))).toBe(true);
});

it("배율 2 이상에서 2px 튄 기다림 아이콘도 말풍선 꼬리에 닿지 않는다", () => {
  const f = frame({ pose: "sit-raise-hand", icon: "alert", iconLift: 2 });
  const iconTop = iconOrigin(f, ICON_SPRITES.alert).y;
  /** 8px 네모를 45° 돌린 꼬리가 말풍선 아래끝 밑으로 내려오는 CSS px. */
  const tailBelow = 4 * Math.SQRT2;
  for (const scale of [2, 3, 4]) {
    overlay.update([f], scale);
    const y = Number(/, (-?[\d.]+)px\)/.exec(bubbleOf().style.transform)?.[1]);
    expect(iconTop * scale - (y + tailBelow)).toBeGreaterThanOrEqual(1);
  }
});

it("말풍선은 한 줄 말줄임 클래스를 갖는다(80자)", () => {
  overlay.update([frame({ bubble: "가".repeat(80) })], 2);

  expect(bubbleOf().classList.contains(cls("oneLine"))).toBe(true);
});

it("상태별 클래스 — waiting·failed·done, waiting은 맨 위", () => {
  overlay.update(
    [
      frame({ key: "w", status: "waiting", y: 50 }),
      frame({ key: "f", status: "failed", y: 150 }),
      frame({ key: "d", status: "done" }),
    ],
    2,
  );

  expect(bubbleOf("w").classList.contains(cls("waiting"))).toBe(true);
  expect(labelOf("w").classList.contains(cls("waiting"))).toBe(true);
  expect(bubbleOf("f").classList.contains(cls("failed"))).toBe(true);
  expect(bubbleOf("d").classList.contains(cls("done"))).toBe(true);
  expect(Number(bubbleOf("w").style.zIndex)).toBeGreaterThan(
    Number(bubbleOf("f").style.zIndex),
  );
});

it("아래쪽 캐릭터의 말풍선이 위에 온다", () => {
  overlay.update(
    [frame({ key: "up", y: 50 }), frame({ key: "low", y: 150 })],
    2,
  );

  expect(Number(bubbleOf("low").style.zIndex)).toBeGreaterThan(
    Number(bubbleOf("up").style.zIndex),
  );
});

it("다음 update에 없는 key의 요소는 지운다", () => {
  overlay.update([frame({ key: "a" }), frame({ key: "b" })], 2);
  overlay.update([frame({ key: "b" })], 2);

  expect(container.querySelector('[data-key="a"]')).toBeNull();
  expect(bubbleOf("b")).toBeDefined();
});

it("visible: false면 말풍선·이름표 둘 다 숨긴다", () => {
  overlay.update([frame({ visible: false })], 2);

  expect(bubbleOf().hidden).toBe(true);
  expect(labelOf().hidden).toBe(true);
});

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

it("같은 글·같은 위치면 DOM에 다시 쓰지 않는다", () => {
  overlay.update([frame()], 2);
  const bubble = bubbleOf();
  const textNode = bubble.firstChild;
  const writes: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records) writes.push(record.type);
  });
  observer.observe(container, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });

  overlay.update([frame()], 2);

  expect(observer.takeRecords()).toHaveLength(0);
  observer.disconnect();
  expect(writes).toHaveLength(0);
  expect(bubble.firstChild).toBe(textNode);
});

it("CSS 배율이 2 미만이면 작은 창 규칙(최대 폭 축소, 기다림·막힘만), 2 이상이면 지금 규칙(설계 §3.7)", () => {
  overlay.update(
    [frame({ key: "w", status: "waiting" }), frame({ key: "k" })],
    1,
  );
  expect(bubbleOf("w").hidden).toBe(false);
  expect(bubbleOf("w").style.maxWidth).toBe("144px");
  expect(bubbleOf("k").hidden).toBe(true);
  expect(labelOf("k").hidden).toBe(true);
  overlay.update([frame({ key: "k" })], 2);
  expect(bubbleOf("k").hidden).toBe(false);
  expect(bubbleOf("k").style.maxWidth).toBe("192px");
});

it("기기 픽셀 배율과 dpr 비율이 분수여도 내림하지 않는다(기기 픽셀 기준 정수 배율 — 설계 §3.7)", () => {
  overlay.update([frame({ x: 100, status: "waiting" })], 1.6);

  expect(bubbleOf().style.transform).toContain(`${100 * 1.6}px`);
});

it("배율이 바뀌면 위치만 다시 쓴다", () => {
  overlay.update([frame()], 2);
  const before = bubbleOf().style.transform;
  overlay.update([frame()], 4);

  expect(bubbleOf().style.transform).not.toBe(before);
  expect(bubbleOf().style.transform).toContain(`${100 * 4}px`);
});

it("destroy는 모든 요소를 지운다", () => {
  overlay.update([frame({ key: "a" }), frame({ key: "b" })], 2);
  overlay.destroy();

  expect(container.children).toHaveLength(0);
});
