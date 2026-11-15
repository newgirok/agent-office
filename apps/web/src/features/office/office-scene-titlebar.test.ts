// @vitest-environment jsdom
// office-scene이 navigator.windowControlsOverlay를 읽어 오버레이의 금지 영역을
// 잇는지 — Ruling 24. 수치(얼마나 미는지)는 overlay-titlebar.test.ts·
// overlay-titlebar-avoid.test.ts에서 이미 검사하므로, 여기서는 연결만 본다
// (과장된 높이로 "겹친다" 자체를 보장해 수치에 기대지 않는다).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startOfficeScene } from "./office-scene.ts";
import type { FakeRenderer, ManualStore } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

let viewport: HTMLDivElement;
let host: HTMLDivElement;
let overlayHost: HTMLDivElement;

beforeEach(() => {
  viewport = document.createElement("div");
  host = document.createElement("div");
  overlayHost = document.createElement("div");
  host.appendChild(overlayHost);
  viewport.appendChild(host);
  document.body.appendChild(viewport);
  Object.defineProperty(viewport, "clientWidth", { get: () => 400 });
  Object.defineProperty(viewport, "clientHeight", { get: () => 600 });
  vi.stubGlobal("ResizeObserver", undefined);
});

afterEach(() => {
  viewport.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, "windowControlsOverlay");
});

function start(fake: FakeRenderer, store: ManualStore) {
  return startOfficeScene({
    host,
    overlayHost,
    store,
    mountRenderer: () => Promise.resolve(fake.renderer),
    reducedMotion: true,
    now: () => 0,
    document,
  });
}

// 말풍선·이름표 모두 CSS 배율 1(작은 창 규칙, §3.7)에서는 기다림·막힘이 아니면
// 숨어 transform을 안 쓴다(이름표는 배율과 상관없이 글자 자체를 숨김) — status를
// waiting으로 두어 말풍선은 늘 보이게 하고 이걸로 민 자리를 확인한다.
function bubbleTransform(): string {
  return (
    overlayHost.querySelector<HTMLElement>('[data-part="bubble"]')?.style
      .transform ?? ""
  );
}

it("navigator.windowControlsOverlay가 보이면 말풍선을 그 아래로 민다 — 안 보이면 그대로", async () => {
  let visible = true;
  Object.defineProperty(window.navigator, "windowControlsOverlay", {
    configurable: true,
    value: {
      get visible() {
        return visible;
      },
      // width:0 → 띠가 창 왼쪽부터 끝까지. height:1000 → 어떤 y든 겹친다(연결 확인용).
      getTitlebarAreaRect: () => ({ x: 0, y: 0, width: 0, height: 1000 }),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  });
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { status: "waiting", bubble: "글" })],
  });

  const scene = await start(fake, store);
  fake.fire();
  const withOverlay = bubbleTransform();

  visible = false;
  window.dispatchEvent(new Event("resize"));
  const withoutOverlay = bubbleTransform();

  expect(withOverlay).not.toBe(withoutOverlay);
  scene.destroy();
});
