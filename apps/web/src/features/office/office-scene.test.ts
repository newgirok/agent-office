// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CharacterFrame } from "../../lib/render/director.ts";
import { createOfficeStore } from "../../lib/office/office-store.ts";
import type { OfficeStore } from "../../lib/office/office-store.ts";
import { DESKS, DOOR } from "../../lib/render/office-layout.ts";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import { footPoint, headPoint } from "../../lib/render/overlay-points.ts";
import styles from "../../lib/render/overlay.module.css";
import { zoneOfDesk } from "../../lib/render/team-colors.ts";
import { fitView } from "../../lib/render/view-fit.ts";
import type { CharacterPick } from "./office-scene.ts";
import { startOfficeScene } from "./office-scene.ts";
import type { FakeRenderer } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

function cls(name: string): string {
  return styles[name] ?? "없음";
}

let viewport: HTMLDivElement;
let host: HTMLDivElement;
let overlayHost: HTMLDivElement;
let hidden = false;

// 이름표가 숨지 않는(fit.small이 아닌) 실제 사무실 크기 — 5단계 기본 창과 같다.
const OFFICE_WIDTH = 960;
const OFFICE_HEIGHT = 576;

beforeEach(() => {
  viewport = document.createElement("div");
  host = document.createElement("div");
  overlayHost = document.createElement("div");
  host.appendChild(overlayHost);
  viewport.appendChild(host);
  document.body.appendChild(viewport);
  Object.defineProperty(viewport, "clientWidth", {
    configurable: true,
    get: () => OFFICE_WIDTH,
  });
  Object.defineProperty(viewport, "clientHeight", {
    configurable: true,
    get: () => OFFICE_HEIGHT,
  });
  hidden = false;
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
});

afterEach(() => {
  viewport.remove();
  Reflect.deleteProperty(document, "hidden");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function options(
  store: OfficeStore,
  mountRenderer: (h: HTMLElement) => Promise<OfficeRenderer>,
  signal?: AbortSignal,
  bridge?: AgentOfficeBridge,
  onSelect?: (pick: CharacterPick | null) => void,
) {
  return {
    host,
    overlayHost,
    store,
    mountRenderer,
    reducedMotion: true,
    now: () => 0,
    document,
    ...(signal === undefined ? {} : { signal }),
    ...(bridge === undefined ? {} : { bridge }),
    ...(onSelect === undefined ? {} : { onSelect }),
  };
}

it("스토어가 바뀐 뒤 ticker가 돌면 draw가 그 key 프레임을, 오버레이가 말풍선을 받는다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents: [] });
  await startOfficeScene(options(store, () => Promise.resolve(fake.renderer)));

  store.set({
    connection: "open",
    agents: [agent("a", { bubble: "auth.ts 읽는 중", status: "waiting" })],
  });
  fake.fire();

  const frames = fake.draw.mock.lastCall?.[0] ?? [];
  expect(frames.map((f) => f.key)).toEqual(["a"]);
  expect(fake.draw.mock.lastCall?.[1]).toBe(0); // 장면 시계 now()
  expect(overlayHost.textContent).toContain("auth.ts 읽는 중");
});

/** 실제 투영(`fitView(960, 576)`) — `office-scene.ts`가 내부에서 쓰는 것과 같다. */
const FIT = fitView(OFFICE_WIDTH, OFFICE_HEIGHT);

function frameOf(fake: FakeRenderer, key: string): CharacterFrame {
  const frame = fake.draw.mock.lastCall?.[0].find((f) => f.key === key);
  if (frame === undefined) throw new Error(`${key} 프레임이 없다`);
  return frame;
}

function expectPick(f: CharacterFrame) {
  return { key: f.key, at: headPoint(f, FIT), zone: zoneOfDesk(f.deskId) };
}

it("이름표 버튼 click → onSelect({key, at, zone})", async () => {
  const fake = fakeRenderer();
  const onSelect = vi.fn<(pick: CharacterPick | null) => void>();
  const store = manualStore({ connection: "open", agents: [agent("a")] });
  const scene = await startOfficeScene(
    options(
      store,
      () => Promise.resolve(fake.renderer),
      undefined,
      undefined,
      onSelect,
    ),
  );
  fake.fire();

  const button = overlayHost.querySelector<HTMLElement>('[data-agent-key="a"]');
  expect(button?.tagName).toBe("BUTTON");
  button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith(expectPick(frameOf(fake, "a")));
  scene.destroy();
});

it("역할 아이콘(이름표 바로 왼쪽)을 눌러도 같은 key — 캔버스로 안 빠진다(Minor 5 리뷰)", async () => {
  const fake = fakeRenderer();
  const onSelect = vi.fn<(pick: CharacterPick | null) => void>();
  const store = manualStore({ connection: "open", agents: [agent("a")] });
  const scene = await startOfficeScene(
    options(
      store,
      () => Promise.resolve(fake.renderer),
      undefined,
      undefined,
      onSelect,
    ),
  );
  fake.fire();

  const role = overlayHost.querySelector<HTMLElement>(
    '[data-key="a"][data-part="role"]',
  );
  expect(role?.getAttribute("data-agent-key")).toBe("a");
  role?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  expect(onSelect).toHaveBeenCalledWith(expectPick(frameOf(fake, "a")));
  scene.destroy();
});

it("캐릭터 몸(머리~발 사이) 좌표를 누르면 pickCharacter 경로로 같은 key", async () => {
  const fake = fakeRenderer();
  const onSelect = vi.fn<(pick: CharacterPick | null) => void>();
  const store = manualStore({ connection: "open", agents: [agent("a")] });
  const scene = await startOfficeScene(
    options(
      store,
      () => Promise.resolve(fake.renderer),
      undefined,
      undefined,
      onSelect,
    ),
  );
  fake.fire();

  const frame = frameOf(fake, "a");
  const head = headPoint(frame, FIT);
  const foot = footPoint(frame, FIT);
  const midY = Math.round((head.y + foot.y) / 2);
  // host에 바로 dispatch(이름표·역할 아이콘이 아닌 몸)해 pickCharacter로 간다.
  host.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      clientX: foot.x,
      clientY: midY,
    }),
  );

  expect(onSelect).toHaveBeenCalledWith(expectPick(frame));
  scene.destroy();
});

it("사무실 안의 실제 빈 바닥을 누르면 onSelect(null)", async () => {
  const fake = fakeRenderer();
  const onSelect = vi.fn<(pick: CharacterPick | null) => void>();
  const store = manualStore({ connection: "open", agents: [agent("a")] });
  const scene = await startOfficeScene(
    options(
      store,
      () => Promise.resolve(fake.renderer),
      undefined,
      undefined,
      onSelect,
    ),
  );
  fake.fire();

  const foot = footPoint(frameOf(fake, "a"), FIT);
  // 사무실 폭(960)·높이(576) 안이지만 캐릭터 상자에서 한참 떨어진 빈 바닥.
  host.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      clientX: Math.min(OFFICE_WIDTH - 1, foot.x + 300),
      clientY: Math.min(OFFICE_HEIGHT - 1, foot.y + 150),
    }),
  );

  expect(onSelect).toHaveBeenCalledWith(null);
  scene.destroy();
});

it("setSelected(k) 뒤 그 이름표에 선택 클래스, 다른 key로 바꾸면 옮겨 간다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a"), agent("b")],
  });
  const scene = await startOfficeScene(
    options(store, () => Promise.resolve(fake.renderer)),
  );
  fake.fire();

  const labelOf = (key: string) =>
    overlayHost.querySelector<HTMLElement>(
      `[data-key="${key}"][data-part="label"]`,
    );

  scene.setSelected("a");
  expect(labelOf("a")?.classList.contains(cls("selected"))).toBe(true);
  expect(labelOf("b")?.classList.contains(cls("selected"))).toBe(false);

  scene.setSelected("b");
  expect(labelOf("a")?.classList.contains(cls("selected"))).toBe(false);
  expect(labelOf("b")?.classList.contains(cls("selected"))).toBe(true);
  scene.destroy();
});

it("연결 알림(같은 빈 배열) 다음 첫 snapshot의 캐릭터는 문이 아니라 좌석에 바로 놓인다", async () => {
  class FakeSocket {
    static last: FakeSocket | null = null;
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    constructor() {
      FakeSocket.last = this;
    }
    close(): void {}
  }
  const store = createOfficeStore({
    url: "ws://127.0.0.1:4280/ws",
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
    schedule: () => () => {},
  });
  const fake = fakeRenderer();
  const scene = await startOfficeScene(
    options(store, () => Promise.resolve(fake.renderer)),
  );

  FakeSocket.last?.onopen?.();
  fake.fire();
  FakeSocket.last?.onmessage?.({
    data: JSON.stringify({
      type: "snapshot",
      agents: [agent("a"), agent("b")],
    }),
  });
  fake.fire();

  const frames = fake.draw.mock.lastCall?.[0] ?? [];
  const spots = frames.map((f) => ({ x: f.x, y: f.y }));
  expect(spots).toEqual([DESKS[0]?.seat, DESKS[1]?.seat]);
  expect(spots).not.toContainEqual(DOOR);
  scene.destroy();
});

it("탭이 숨으면 ticker.stop, 다시 보이면 start", async () => {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents: [] });
  await startOfficeScene(options(store, () => Promise.resolve(fake.renderer)));

  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(fake.stop).toHaveBeenCalledTimes(1);

  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(fake.start).toHaveBeenCalled();
  expect(fake.renderer.ticker.started).toBe(true);
});

it("브리지 onVisibility로도 ticker를 멈추고 시작한다 — 문서 hidden이 더 우선, destroy에서 구독 해제", async () => {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents: [] });
  const listeners: ((visible: boolean) => void)[] = [];
  const unsubscribe = vi.fn();
  const bridge: AgentOfficeBridge = {
    readToken: () => "",
    onVisibility: (listener) => {
      listeners.push(listener);
      return unsubscribe;
    },
  };
  const scene = await startOfficeScene(
    options(store, () => Promise.resolve(fake.renderer), undefined, bridge),
  );
  fake.start.mockClear();
  fake.stop.mockClear();
  listeners[0]?.(false);
  expect(fake.stop).toHaveBeenCalledTimes(1);
  listeners[0]?.(true);
  expect(fake.start).toHaveBeenCalledTimes(1);
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  fake.start.mockClear();
  listeners[0]?.(true);
  expect(fake.start).not.toHaveBeenCalled();
  scene.destroy();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});

it("destroy — 렌더러 destroy 한 번, 구독·오버레이 해제, 두 번 불러도 안전", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "고치는 중", status: "waiting" })],
  });
  const scene = await startOfficeScene(
    options(store, () => Promise.resolve(fake.renderer)),
  );
  fake.fire();
  expect(overlayHost.textContent).toContain("고치는 중");

  scene.destroy();
  scene.destroy();

  expect(fake.destroy).toHaveBeenCalledTimes(1);
  expect(store.listenerCount()).toBe(0);
  expect(overlayHost.children).toHaveLength(0);
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(fake.stop).not.toHaveBeenCalled();
});

it("마운트가 끝나기 전에 취소되면 끝난 렌더러를 바로 destroy하고 아무것도 붙이지 않는다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents: [agent("a")] });
  let resolveMount: (r: OfficeRenderer) => void = () => {};
  const mounting = new Promise<OfficeRenderer>((resolve) => {
    resolveMount = resolve;
  });
  const controller = new AbortController();
  const started = startOfficeScene(
    options(store, () => mounting, controller.signal),
  );
  controller.abort();
  resolveMount(fake.renderer);
  const scene = await started;
  scene.destroy();

  expect(fake.destroy).toHaveBeenCalledTimes(1);
  expect(fake.callbacks).toHaveLength(0);
  expect(store.listenerCount()).toBe(0);
  expect(fake.setViewport).not.toHaveBeenCalled();
});

it("ticker 콜백 안의 오류는 잡고 그 프레임만 건너뛴다(글은 로그에 넣지 않음)", async () => {
  const fake = fakeRenderer();
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "비밀 글" })],
  });
  await startOfficeScene(options(store, () => Promise.resolve(fake.renderer)));
  fake.draw.mockImplementationOnce(() => {
    throw new Error("비밀 글");
  });

  expect(() => fake.fire()).not.toThrow();
  fake.fire();

  expect(fake.draw).toHaveBeenCalledTimes(2);
  expect(errors).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(errors.mock.calls)).not.toContain("비밀 글");
});

it("mountRenderer가 실패하면 그 오류로 거절한다(에러 경계가 받도록)", async () => {
  const store = manualStore({ connection: "open", agents: [] });
  const failure = new Error("WebGL 없음");

  await expect(
    startOfficeScene(options(store, () => Promise.reject(failure))),
  ).rejects.toBe(failure);
  expect(store.listenerCount()).toBe(0);
});

it("마운트 뒤 시작 단계가 던지면 붙인 것을 모두 풀고 렌더러를 한 번 destroy한 뒤 거절한다", async () => {
  const fake = fakeRenderer();
  const failure = new Error("setViewport 실패");
  fake.setViewport.mockImplementationOnce(() => {
    throw failure;
  });
  const store = manualStore({ connection: "open", agents: [agent("a")] });

  await expect(
    startOfficeScene(options(store, () => Promise.resolve(fake.renderer))),
  ).rejects.toBe(failure);

  expect(fake.destroy).toHaveBeenCalledTimes(1);
  expect(store.listenerCount()).toBe(0);
  expect(overlayHost.children).toHaveLength(0);
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("resize"));
  expect(fake.stop).not.toHaveBeenCalled();
  expect(fake.setViewport).toHaveBeenCalledTimes(1);
});
