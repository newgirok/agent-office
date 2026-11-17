// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { headPoint } from "./overlay-points.ts";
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
    bubble: "auth.ts 읽는 중",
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

it("말풍선 글을 textContent로 적고, 위치는 머리 위 투영 점", () => {
  overlay.update([frame()], big);

  const bubble = bubbleOf();
  expect(bubble.textContent).toBe("auth.ts 읽는 중");
  expect(bubble.style.transform).toContain(`${headPoint(frame(), big).x}px`);
  expect(bubble.hidden).toBe(false);
});

it("말풍선의 <b>x</b>는 글자 그대로 — 자식 요소가 생기지 않는다(S5)", () => {
  overlay.update([frame({ bubble: "<b>x</b>" })], big);

  const bubble = bubbleOf();
  expect(bubble.textContent).toBe("<b>x</b>");
  expect(bubble.children).toHaveLength(0);
  expect(container.querySelector("b")).toBeNull();
});

it("빈 말풍선은 숨긴다", () => {
  overlay.update([frame({ bubble: "" })], big);

  expect(bubbleOf().hidden).toBe(true);
  expect(labelOf().hidden).toBe(false);
});

it("빈 말풍선이라도 막힘은 '막혔어요', 기다림은 '기다리는 중'을 보인다", () => {
  // x를 떨어뜨려 둔다 — 같은 자리면 겹침 피하기(Task 8)가 waiting을 남기고
  // failed를 밀어낸다. 이 테스트는 그 배치가 아니라 기본 문구만 본다.
  overlay.update(
    [
      frame({ key: "f", status: "failed", bubble: "", x: 50 }),
      frame({ key: "w", status: "waiting", bubble: "", x: 250 }),
      frame({ key: "d", status: "done", bubble: "", x: 450 }),
    ],
    big,
  );

  expect(bubbleOf("f").hidden).toBe(false);
  expect(bubbleOf("f").textContent).toBe("막혔어요");
  expect(bubbleOf("w").hidden).toBe(false);
  expect(bubbleOf("w").textContent).toBe("기다리는 중");
  expect(bubbleOf("d").hidden).toBe(true);
});

it("글이 있으면 기본 문구 대신 그 글을 보인다", () => {
  overlay.update([frame({ status: "waiting", bubble: "권한 요청" })], big);

  expect(bubbleOf().textContent).toBe("권한 요청");
});

it("기다림은 말풍선·꼬리·이름표 모두 기다림 클래스(노랑 채움)", () => {
  overlay.update([frame({ status: "waiting" })], big);

  const tail = container.querySelector<HTMLElement>('[data-part="tail"]');
  expect(bubbleOf().classList.contains(cls("waiting"))).toBe(true);
  expect(tail?.classList.contains(cls("waiting"))).toBe(true);
  expect(labelOf().classList.contains(cls("waiting"))).toBe(true);
});

it("말풍선은 한 줄 말줄임 클래스를 갖는다(80자)", () => {
  overlay.update([frame({ bubble: "가".repeat(80) })], big);

  expect(bubbleOf().classList.contains(cls("oneLine"))).toBe(true);
});

it("상태별 클래스 — waiting·failed·done, waiting은 맨 위", () => {
  // y·x를 넓게 벌려(B5 최소 간격 4px·Ruling 7 이웃 이름표와 안 겹치게) 세 말풍선이 모두 보이게.
  overlay.update(
    [
      frame({ key: "w", status: "waiting", y: 20 }),
      frame({ key: "f", status: "failed", y: 220 }),
      frame({ key: "d", status: "done", x: 400 }),
    ],
    big,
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
    big,
  );

  expect(Number(bubbleOf("low").style.zIndex)).toBeGreaterThan(
    Number(bubbleOf("up").style.zIndex),
  );
});

it("다음 update에 없는 key의 요소는 지운다", () => {
  overlay.update([frame({ key: "a" }), frame({ key: "b" })], big);
  overlay.update([frame({ key: "b" })], big);

  expect(container.querySelector('[data-key="a"]')).toBeNull();
  expect(bubbleOf("b")).toBeDefined();
});

it("visible: false면 말풍선·이름표 둘 다 숨긴다", () => {
  overlay.update([frame({ visible: false })], big);

  expect(bubbleOf().hidden).toBe(true);
  expect(labelOf().hidden).toBe(true);
});

it("같은 글·같은 위치면 DOM에 다시 쓰지 않는다", () => {
  overlay.update([frame()], big);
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

  overlay.update([frame()], big);

  expect(observer.takeRecords()).toHaveLength(0);
  observer.disconnect();
  expect(writes).toHaveLength(0);
  expect(bubble.firstChild).toBe(textNode);
});

it("폭 720일 때의 방 배율 미만(fit.small)이면 작은 창 규칙(최대 폭 축소, 기다림·막힘만), 그 이상이면 지금 규칙(설계 §3.7)", () => {
  overlay.update(
    [frame({ key: "w", status: "waiting" }), frame({ key: "k" })],
    fitView(480, 288),
  );
  expect(bubbleOf("w").hidden).toBe(false);
  expect(bubbleOf("w").style.maxWidth).toBe("144px");
  expect(bubbleOf("k").hidden).toBe(true);
  expect(labelOf("k").hidden).toBe(true);
  overlay.update([frame({ key: "k" })], big);
  expect(bubbleOf("k").hidden).toBe(false);
  expect(bubbleOf("k").style.maxWidth).toBe("192px");
});

it("투영 좌표는 정수 CSS px로 쓴다(어중간한 창 크기에서도)", () => {
  overlay.update([frame({ x: 100.3, status: "waiting" })], fitView(487, 301));

  expect(bubbleOf().style.transform).toMatch(/^translate\(-?\d+px, -?\d+px\)$/);
});

it("창 크기(fit)가 바뀌면 위치만 다시 쓴다", () => {
  overlay.update([frame()], big);
  const before = bubbleOf().style.transform;
  const wide = fitView(1920, 977);
  overlay.update([frame()], wide);

  expect(bubbleOf().style.transform).not.toBe(before);
  expect(bubbleOf().style.transform).toContain(
    `${headPoint(frame(), wide).x}px`,
  );
});

it("destroy는 모든 요소를 지운다", () => {
  overlay.update([frame({ key: "a" }), frame({ key: "b" })], big);
  overlay.destroy();

  expect(container.children).toHaveLength(0);
});

it("이름표는 BUTTON·type=button·data-agent-key, aria-label에 역할과 폴더", () => {
  overlay.update([frame({ label: "구현", folder: "office-3d" })], big);

  const label = labelOf();
  expect(label.tagName).toBe("BUTTON");
  expect((label as HTMLButtonElement).type).toBe("button");
  expect(label.getAttribute("data-agent-key")).toBe("a");
  expect(label.getAttribute("aria-label")).toBe("구현 · office-3d");
});

it("setSelected(key) 뒤 그 이름표만 선택 클래스, null이면 지운다", () => {
  overlay.update([frame({ key: "a" }), frame({ key: "b" })], big);

  overlay.setSelected("a");
  expect(labelOf("a").classList.contains(cls("selected"))).toBe(true);
  expect(labelOf("b").classList.contains(cls("selected"))).toBe(false);

  overlay.setSelected("b");
  expect(labelOf("a").classList.contains(cls("selected"))).toBe(false);
  expect(labelOf("b").classList.contains(cls("selected"))).toBe(true);

  overlay.setSelected(null);
  expect(labelOf("b").classList.contains(cls("selected"))).toBe(false);
});

it("역할 아이콘도 같은 key로 data-agent-key — 캔버스로 안 빠지고 누를 수 있다(Minor 5 리뷰)", () => {
  overlay.update([frame()], big);

  const role = container.querySelector<HTMLElement>(
    '[data-key="a"][data-part="role"]',
  );
  expect(role?.getAttribute("data-agent-key")).toBe("a");
  expect(role?.tagName).toBe("DIV"); // 버튼은 아니다 — 키보드 대상은 이름표만.
});
