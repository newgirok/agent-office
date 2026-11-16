// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { App, parseDemoMode } from "./app.tsx";
import type { OfficeStore } from "./lib/office/office-store.ts";

// 테스트에서는 three를 읽지 않는다 — 기본 렌더러 모듈을 가짜로 바꾼다.
vi.mock("./lib/render3d/three-renderer.ts", () => ({
  mountThreeRenderer: () =>
    Promise.resolve({
      draw: () => {},
      setBoard: () => {},
      setViewport: () => {},
      ticker: { add: () => {}, start: () => {}, stop: () => {}, started: true },
      destroy: () => {},
    }),
}));

const demoAgent: AgentView = {
  key: "demo",
  sessionId: "demo",
  agentId: null,
  agentType: null,
  folder: "demo",
  branch: null,
  status: "idle",
  waitingReason: null,
  activity: null,
  bubble: "",
  updatedAt: 0,
  latencyMs: null,
};

const demoSnapshot = { connection: "open" as const, agents: [demoAgent] };

// app.tsx가 데모 쿼리일 때 동적 import하는 모듈 — 실제 데모 데이터 없이 흉내만.
// (getSnapshot은 매번 같은 객체를 돌려줘야 한다 — useSyncExternalStore 계약.)
vi.mock("./lib/office/demo-store.ts", () => ({
  createDemoStore: (): OfficeStore => ({
    subscribe: () => () => {},
    getSnapshot: () => demoSnapshot,
  }),
}));

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const fakeAgent: AgentView = {
  key: "s1",
  sessionId: "s1",
  agentId: null,
  agentType: null,
  folder: "office",
  branch: "main",
  status: "idle",
  waitingReason: null,
  activity: null,
  bubble: "쉬는 중",
  updatedAt: 0,
  latencyMs: null,
};

const fakeSnapshot = { connection: "open" as const, agents: [fakeAgent] };

function fakeStore(): OfficeStore {
  return {
    subscribe: () => () => {},
    getSnapshot: () => fakeSnapshot,
  };
}

it("제목·사무실 아래에 접힌 글 목록을 함께 그린다", async () => {
  render(<App store={fakeStore()} />);
  await act(async () => {});

  expect(screen.getByText("agent-office")).toBeDefined();
  const details = screen.getByText("쉬는 중").closest("details");
  expect(details?.open).toBe(false);
});

it("브리지(window.agentOffice)가 있으면 앱 모드 — h1·연결 줄·글 목록 없이 사무실만", async () => {
  vi.stubGlobal("agentOffice", {
    readToken: () => "",
    onVisibility: () => () => {},
  });
  render(<App store={fakeStore()} />);
  await act(async () => {});

  expect(screen.queryByText("agent-office")).toBeNull();
  // 브라우저 모드의 연결 줄(<p role="status">)은 없다 — 제목 띠 칩 영역(<span
  // role="status">)과는 다른 자리(office-view.test.tsx 참고).
  expect(document.querySelector('p[role="status"]')).toBeNull();
  expect(document.querySelector("details")).toBeNull();
});

it("parseDemoMode: demo=all·cycle만 모드로 읽고 그 밖은 null", () => {
  expect(parseDemoMode("?demo=all")).toBe("all");
  expect(parseDemoMode("?demo=cycle")).toBe("cycle");
  expect(parseDemoMode("")).toBeNull();
  expect(parseDemoMode("?demo=other")).toBeNull();
});

it("store prop이 없고 ?demo=cycle이면 데모 스토어를 불러와 연결 줄에 데모가 보인다", async () => {
  window.history.pushState({}, "", "/?demo=cycle");
  render(<App />);
  await act(async () => {});

  expect(screen.getByRole("status").textContent).toBe("연결됨 · 데모");
});

it("store prop이 있으면 ?demo가 있어도 그 store를 그대로 쓴다(데모 표시 없음)", async () => {
  window.history.pushState({}, "", "/?demo=cycle");
  render(<App store={fakeStore()} />);
  await act(async () => {});

  expect(screen.getByRole("status").textContent).toBe("연결됨");
});

it("기본 스토어는 같은 출처의 /ws에 붙는다(브리지 없음·쿼리 없음)", async () => {
  class RecordingSocket {
    static urls: string[] = [];
    onopen: (() => void) | null = null;
    onclose: (() => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    constructor(url: string) {
      RecordingSocket.urls.push(url);
    }
    close(): void {}
  }
  vi.stubGlobal("WebSocket", RecordingSocket);
  vi.resetModules();
  const fresh = await import("./app.tsx");

  render(<fresh.App />);
  await act(async () => {});

  expect(RecordingSocket.urls).toEqual([`ws://${window.location.host}/ws`]);
});

it("DEV가 아니면(프로덕션) ?demo=all이 있어도 쿼리를 무시하고 실제 스토어로 그린다", async () => {
  vi.stubEnv("DEV", false);
  window.history.pushState({}, "", "/?demo=all");
  render(<App />);
  await act(async () => {});

  // 데모 스토어는 영원히 로드되지 않으므로, 빈 화면이 아니라 실제(기본) 스토어로
  // 그려져야 한다 — 연결 상태 줄이 보이고 "데모" 표시는 없다.
  expect(screen.getByRole("status").textContent).toBe("연결 중");
});
