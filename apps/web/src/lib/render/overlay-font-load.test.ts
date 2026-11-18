/**
 * 글꼴 로드 뒤 다시 재기(최종 리뷰 M1) — IBM Plex Sans KR이 다 불러와지기 전에 잰
 * 말풍선·이름표 폭은 대체 글꼴 폭이다. `document.fonts`의 `loadingdone`이 오면 오버레이가
 * 폭 캐시(말풍선 글·이름표 맞춤)를 비워 다음 update에서 진짜 글꼴로 다시 잰다.
 * jsdom에는 `document.fonts`·`OffscreenCanvas`가 없어 가짜를 둔다 — 가짜 `measureText`는
 * "글꼴 로드" 뒤 글자 폭이 바뀐다.
 */

// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { labelFrame, labelIn } from "./overlay-label-test-kit.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { fitView } from "./view-fit.ts";

let container: HTMLDivElement;
let overlay: Overlay;
let fonts: EventTarget;
/** 글자 하나 폭 — 대체 글꼴은 넓고(12) 진짜 글꼴은 좁다(2). */
let charPx = 12;
const measured: string[] = [];

class FakeOffscreenCanvas {
  getContext() {
    return {
      font: "",
      measureText(text: string) {
        measured.push(`${this.font}|${text}`);
        return { width: Array.from(text).length * charPx };
      },
    };
  }
}

beforeEach(() => {
  charPx = 12;
  measured.length = 0;
  fonts = new EventTarget();
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: fonts,
  });
  vi.stubGlobal("OffscreenCanvas", FakeOffscreenCanvas);
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  overlay.destroy();
  container.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "fonts");
});

const fit = fitView(960, 576);
const frames = () => [
  labelFrame({ label: "custom-worker-quarterly", bubble: "auth.ts 읽는 중" }),
];

it("글꼴 로드 전에 잰 이름표는 로드(loadingdone) 뒤 진짜 폭으로 다시 맞춘다", () => {
  overlay = createOverlay(container);
  overlay.update(frames(), fit);
  const before = labelIn(container).textContent ?? "";
  expect(before).toContain("…"); // 넓은 대체 글꼴로는 칸에 안 들어간다

  charPx = 2; // 진짜 글꼴이 들어왔다
  overlay.update(frames(), fit);
  expect(labelIn(container).textContent).toBe(before); // 캐시 — 아직 옛 폭

  fonts.dispatchEvent(new Event("loadingdone"));
  overlay.update(frames(), fit);
  expect(labelIn(container).textContent).toBe("custom-worker-quarterly");
});

it("말풍선 글 폭도 로드 뒤 한 번 다시 재고, 그다음엔 다시 캐시를 쓴다", () => {
  overlay = createOverlay(container);
  const bubbleCalls = () =>
    measured.filter((m) => m.includes("12px") && m.endsWith("|auth.ts 읽는 중"))
      .length;
  overlay.update(frames(), fit);
  overlay.update(frames(), fit);
  expect(bubbleCalls()).toBe(1);

  fonts.dispatchEvent(new Event("loadingdone"));
  overlay.update(frames(), fit);
  overlay.update(frames(), fit);
  expect(bubbleCalls()).toBe(2);
});

it("destroy 뒤에는 글꼴 이벤트를 더 듣지 않는다", () => {
  overlay = createOverlay(container);
  overlay.update(frames(), fit);
  overlay.destroy();
  const calls = measured.length;
  fonts.dispatchEvent(new Event("loadingdone"));
  expect(measured.length).toBe(calls);
  overlay = createOverlay(container); // afterEach의 destroy용
});
