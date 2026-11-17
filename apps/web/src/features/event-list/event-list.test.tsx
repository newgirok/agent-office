// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import {
  createOfficeStore,
  type OfficeStore,
} from "../../lib/office/office-store.ts";
import { EventList } from "./event-list.tsx";
import { EventListErrorBoundary } from "./event-list-error-boundary.tsx";

afterEach(cleanup);

// subscribe·getSnapshot이 매 렌더 안정된 함수인지 확인하려고 실제 스토어를
// 쓴다 — 가짜 WebSocket은 연결 횟수만 센다.
class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  close(): void {
    this.onclose?.();
  }
}

interface ScheduledCall {
  fn: () => void;
  ms: number;
}

function makeSchedule(): {
  schedule: (fn: () => void, ms: number) => () => void;
  calls: ScheduledCall[];
} {
  const calls: ScheduledCall[] = [];
  const schedule = (fn: () => void, ms: number): (() => void) => {
    calls.push({ fn, ms });
    return () => {};
  };
  return { schedule, calls };
}

beforeEach(() => {
  FakeWebSocket.instances = [];
});

function storeWith(agents: AgentView[]): OfficeStore {
  const snapshot = { connection: "open" as const, agents };
  return {
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
  };
}

function agent(overrides: Partial<AgentView>): AgentView {
  return {
    key: "k",
    sessionId: "s",
    agentId: null,
    agentType: null,
    folder: "folder",
    branch: "main",
    status: "idle",
    waitingReason: null,
    activity: null,
    bubble: "쉬는 중",
    updatedAt: 0,
    latencyMs: null,
    ...overrides,
  };
}

it("세션별로 묶어서 보여준다", () => {
  const agents = [
    agent({ key: "a", sessionId: "s1", folder: "office-a", branch: "main" }),
    agent({ key: "b", sessionId: "s2", folder: "office-b", branch: "dev" }),
  ];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.querySelectorAll("h2")).toHaveLength(2);
});

it("말풍선 글은 텍스트로만 그린다 — img 태그가 만들어지지 않는다", () => {
  const malicious = "<img src=x onerror=alert(1)>";
  const agents = [agent({ bubble: malicious })];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.textContent).toContain(malicious);
  expect(container.querySelector("img")).toBeNull();
});

it("showConnection={false}면 '연결됨' 글이 없다(연결 상태 줄이 다른 곳에 이미 있을 때)", () => {
  const agents = [agent({})];
  const { container } = render(
    <EventList store={storeWith(agents)} showConnection={false} />,
  );

  expect(container.textContent).not.toContain("연결됨");
});

it("showConnection 생략(기본 true)이면 '연결됨' 글이 있다", () => {
  const agents = [agent({})];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.textContent).toContain("연결됨");
});

it("지연을 ms 단위로 보여준다", () => {
  const agents = [agent({ latencyMs: 123 })];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.textContent).toContain("123ms");
});

it("같은 세션의 에이전트 둘은 한 묶음(h2 하나)에 들어간다", () => {
  const agents = [
    agent({ key: "a", sessionId: "s1", agentId: null }),
    agent({
      key: "b",
      sessionId: "s1",
      agentId: "sub-1",
      agentType: "reviewer",
    }),
  ];
  const { container } = render(<EventList store={storeWith(agents)} />);

  expect(container.querySelectorAll("h2")).toHaveLength(1);
  expect(container.querySelectorAll("li")).toHaveLength(2);
});

it("묶음 제목은 메인 행의 folder — 서브에이전트 행이 배열 앞에 와도 그 folder를 쓰지 않는다", () => {
  const agents = [
    agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      agentType: "reviewer",
      folder: "agent-a648",
    }),
    agent({ key: "main", sessionId: "s1", agentId: null, folder: "app" }),
  ];
  const { container } = render(<EventList store={storeWith(agents)} />);

  const title = container.querySelector("h2")?.textContent ?? "";
  expect(title).toContain("app");
  expect(title).not.toContain("agent-a648");
});

it("waiting 행이 있는 세션 묶음이 먼저 보인다", () => {
  const agents = [
    agent({ key: "a", sessionId: "s1", folder: "folder-a", status: "idle" }),
    agent({
      key: "b",
      sessionId: "s2",
      folder: "folder-b",
      status: "waiting",
    }),
  ];
  const { container } = render(<EventList store={storeWith(agents)} />);

  const titles = [...container.querySelectorAll("h2")].map(
    (h2) => h2.textContent,
  );
  expect(titles[0]).toContain("folder-b");
});

it("묶음 안에서는 waiting 행이 먼저 보인다", () => {
  const agents = [
    agent({ key: "a", sessionId: "s1", agentId: null, status: "idle" }),
    agent({
      key: "b",
      sessionId: "s1",
      agentId: "sub-1",
      status: "waiting",
    }),
  ];
  const { container } = render(<EventList store={storeWith(agents)} />);

  const firstRowKey = container
    .querySelector("li")
    ?.querySelector("span")?.textContent;
  expect(firstRowKey).toBe("서브에이전트");
});

it("EventListErrorBoundary로 감싸면 자식이 던져도 대체 문구를 보여준다", () => {
  // React가 에러 경계로 잡힌 오류를 console.error로 남긴다(개발 모드) — 이 테스트
  // 안에서만 막고 끝에 복원한다(전역으로 끄지 않음, Task B3).
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  function Throws(): never {
    throw new Error("boom");
  }
  const { container } = render(
    <EventListErrorBoundary>
      <Throws />
    </EventListErrorBoundary>,
  );

  expect(container.textContent).toBe(
    "목록을 그리지 못했습니다. 새로 고침해 주세요.",
  );
  consoleError.mockRestore();
});

it("여러 번 다시 그려도 연결은 한 번만 열리고 닫기 타이머가 예약되지 않는다", () => {
  const { schedule, calls } = makeSchedule();
  const store = createOfficeStore({
    url: "ws://127.0.0.1:4280/ws",
    WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    schedule,
  });

  const { rerender } = render(<EventList store={store} />);
  rerender(<EventList store={store} />);
  rerender(<EventList store={store} />);

  expect(FakeWebSocket.instances).toHaveLength(1);
  expect(calls).toHaveLength(0);
});
