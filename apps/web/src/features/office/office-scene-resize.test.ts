// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DESKS } from "../../lib/render/office-layout.ts";
import { startOfficeScene } from "./office-scene.ts";
import type { FakeRenderer, ManualStore } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

let viewport: HTMLDivElement;
let host: HTMLDivElement;
let overlayHost: HTMLDivElement;
let width = 0;
let height = 0;

beforeEach(() => {
  viewport = document.createElement("div");
  host = document.createElement("div");
  overlayHost = document.createElement("div");
  host.appendChild(overlayHost);
  viewport.appendChild(host);
  document.body.appendChild(viewport);
  Object.defineProperty(viewport, "clientWidth", { get: () => width });
  Object.defineProperty(viewport, "clientHeight", { get: () => height });
});

afterEach(() => {
  viewport.remove();
  vi.unstubAllGlobals();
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

it("ResizeObserver로 host 부모(스크롤 영역) 크기에 맞춰 배율을 정하고, 오버레이도 다시 놓는다", async () => {
  let notify: () => void = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe(): void {}
      disconnect(): void {
        disconnect();
      }
    },
  );
  width = 400;
  height = 600;
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "글" })],
  });
  const scene = await start(fake, store);
  expect(fake.setScale).toHaveBeenLastCalledWith({
    scale: 1,
    cssWidth: 480,
    cssHeight: 288,
  });
  fake.fire();

  width = 1000;
  notify();

  expect(fake.setScale).toHaveBeenLastCalledWith({
    scale: 2,
    cssWidth: 960,
    cssHeight: 576,
  });
  const bubble = overlayHost.querySelector<HTMLElement>('[data-part="bubble"]');
  const seatX = DESKS[0]?.seat.x ?? 0;
  expect(bubble?.style.transform).toContain(`${seatX * 2}px`);
  scene.destroy();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it("ResizeObserver가 없으면 window resize로 배율을 다시 정하고, destroy 뒤엔 듣지 않는다", async () => {
  vi.stubGlobal("ResizeObserver", undefined);
  width = 320;
  height = 800;
  const fake = fakeRenderer();
  const scene = await start(
    fake,
    manualStore({ connection: "open", agents: [] }),
  );

  width = 960;
  window.dispatchEvent(new Event("resize"));
  expect(fake.setScale).toHaveBeenLastCalledWith({
    scale: 2,
    cssWidth: 960,
    cssHeight: 576,
  });

  scene.destroy();
  width = 1920;
  window.dispatchEvent(new Event("resize"));
  expect(fake.setScale).toHaveBeenLastCalledWith({
    scale: 2,
    cssWidth: 960,
    cssHeight: 576,
  });
});

it("dpr(화면 배율)이 바뀌면 matchMedia change 신호로 배율을 다시 맞춘다", async () => {
  let dpr = 1;
  const state: { changeListener: (() => void) | null } = {
    changeListener: null,
  };
  const removeListener = vi.fn();
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      expect(query).toBe(`(resolution: ${dpr}dppx)`);
      return {
        matches: false,
        media: query,
        addEventListener: (_: string, listener: () => void) => {
          state.changeListener = listener;
        },
        removeEventListener: removeListener,
      };
    }),
  );
  width = 960;
  height = 576;
  const fake = fakeRenderer();
  const scene = await start(
    fake,
    manualStore({ connection: "open", agents: [] }),
  );
  expect(fake.setScale).toHaveBeenLastCalledWith({
    scale: 2,
    cssWidth: 960,
    cssHeight: 576,
  });

  dpr = 1.25;
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value: dpr,
  });
  state.changeListener?.();

  expect(fake.setScale).toHaveBeenLastCalledWith({
    scale: 2,
    cssWidth: 768,
    cssHeight: 460.8,
  });

  scene.destroy();
  Reflect.deleteProperty(window, "devicePixelRatio");
});

it("host가 분수 CSS 위치에 있으면(가운데 정렬 등) 기기 픽셀 경계로 평행이동해 보정한다", async () => {
  width = 640;
  height = 384;
  host.getBoundingClientRect = () => ({ left: 152.5, top: 10.1 }) as DOMRect;
  const fake = fakeRenderer();
  const dpr = 1.25;
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value: dpr,
  });

  await start(fake, manualStore({ connection: "open", agents: [] }));

  const match = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(
    host.style.transform,
  );
  const dx = Number(match?.[1]);
  const dy = Number(match?.[2]);
  // 보정 뒤 (위치 × dpr)이 정수 기기 픽셀에 떨어져야 한다.
  expect(Math.abs((152.5 + dx) * dpr - Math.round((152.5 + dx) * dpr))).toBe(0);
  expect(Math.abs((10.1 + dy) * dpr - Math.round((10.1 + dy) * dpr))).toBe(0);

  Reflect.deleteProperty(window, "devicePixelRatio");
});

it("dpr이 0·NaN이면(비정상) 1로 다뤄 alignToDevicePixel이 NaN을 쓰지 않는다", async () => {
  width = 640;
  height = 384;
  host.getBoundingClientRect = () => ({ left: 152.5, top: 10.1 }) as DOMRect;
  const fake = fakeRenderer();
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value: 0,
  });

  await start(fake, manualStore({ connection: "open", agents: [] }));

  expect(host.style.transform).not.toContain("NaN");
  expect(host.style.transform).not.toContain("Infinity");

  Reflect.deleteProperty(window, "devicePixelRatio");
});
