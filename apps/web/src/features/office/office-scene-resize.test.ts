// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { headPoint } from "../../lib/render/overlay-points.ts";
import { fitView } from "../../lib/render/view-fit.ts";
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
  Reflect.deleteProperty(window, "devicePixelRatio");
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

function setDpr(value: number): void {
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value,
  });
}

/** 마지막 setViewport 호출의 (CSS 크기, dpr). */
function lastViewport(fake: FakeRenderer): [number, number, number] {
  const [fit, dpr] = fake.setViewport.mock.lastCall ?? [];
  return [fit?.cssWidth ?? -1, fit?.cssHeight ?? -1, dpr ?? -1];
}

it("ResizeObserver로 host 부모(사무실 영역) 크기에 맞춰 화면을 맞추고, 오버레이도 다시 놓는다", async () => {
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
  width = 960;
  height = 576;
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "글" })],
  });
  const scene = await start(fake, store);
  expect(lastViewport(fake)).toEqual([960, 576, 1]);
  fake.fire();
  const bubble = overlayHost.querySelector<HTMLElement>('[data-part="bubble"]');
  const before = bubble?.style.transform;

  width = 1920;
  height = 1009;
  notify();

  expect(lastViewport(fake)).toEqual([1920, 1009, 1]);
  expect(bubble?.style.transform).not.toBe(before);
  scene.destroy();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it("오버레이는 fit을 그대로 받는다 — 말풍선 꼬리가 투영한 머리 위 x에", async () => {
  vi.stubGlobal("ResizeObserver", undefined);
  width = 960;
  height = 576;
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "글", status: "waiting" })],
  });
  const scene = await start(fake, store);
  fake.fire();

  const frame = fake.draw.mock.lastCall?.[0].find((f) => f.key === "a");
  if (frame === undefined) throw new Error("a 프레임이 없다");
  const tail = overlayHost.querySelector<HTMLElement>('[data-part="tail"]');
  expect(tail?.style.transform).toContain(
    `translate(${headPoint(frame, fitView(960, 576)).x}px,`,
  );
  scene.destroy();
});

it("ResizeObserver가 없으면 window resize로 다시 맞추고, destroy 뒤엔 듣지 않는다", async () => {
  vi.stubGlobal("ResizeObserver", undefined);
  width = 480;
  height = 288;
  const fake = fakeRenderer();
  const scene = await start(
    fake,
    manualStore({ connection: "open", agents: [] }),
  );

  width = 960;
  height = 576;
  window.dispatchEvent(new Event("resize"));
  expect(lastViewport(fake)).toEqual([960, 576, 1]);

  scene.destroy();
  width = 1920;
  window.dispatchEvent(new Event("resize"));
  expect(lastViewport(fake)).toEqual([960, 576, 1]);
});

it("dpr(화면 배율)이 바뀌면 matchMedia change 신호로 새 dpr과 함께 다시 맞춘다", async () => {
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
  expect(lastViewport(fake)).toEqual([960, 576, 1]);

  dpr = 1.25;
  setDpr(dpr);
  state.changeListener?.();

  expect(lastViewport(fake)).toEqual([960, 576, 1.25]);
  scene.destroy();
});

it.each([0, Number.NaN])("dpr이 %s이면(비정상) 1로 넘긴다", async (bad) => {
  width = 960;
  height = 576;
  setDpr(bad);
  const fake = fakeRenderer();

  await start(fake, manualStore({ connection: "open", agents: [] }));

  expect(lastViewport(fake)).toEqual([960, 576, 1]);
});
