import { beforeEach, describe, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { createOfficeStore, type OfficeStore } from "./office-store.ts";

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closeCalls = 0;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  close(): void {
    this.closeCalls += 1;
    this.onclose?.();
  }
}

interface ScheduledCall {
  fn: () => void;
  ms: number;
  cancelled: boolean;
}

function makeSchedule(): {
  schedule: (fn: () => void, ms: number) => () => void;
  calls: ScheduledCall[];
} {
  const calls: ScheduledCall[] = [];
  const schedule = (fn: () => void, ms: number): (() => void) => {
    const call: ScheduledCall = { fn, ms, cancelled: false };
    calls.push(call);
    return () => {
      call.cancelled = true;
    };
  };
  return { schedule, calls };
}

function lastScheduledCall(calls: ScheduledCall[]): ScheduledCall {
  const call = calls.at(-1);
  if (call === undefined) {
    throw new Error("아무 것도 schedule되지 않았다");
  }
  return call;
}

const agentA: AgentView = {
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
  updatedAt: 100,
  latencyMs: null,
};

const agentB: AgentView = {
  key: "s1:sub-1",
  sessionId: "s1",
  agentId: "sub-1",
  agentType: "reviewer",
  folder: "office",
  branch: "main",
  status: "working",
  waitingReason: null,
  activity: "read",
  bubble: "서류 확인 중",
  updatedAt: 200,
  latencyMs: 42,
};

function makeStore(opts?: {
  schedule?: (fn: () => void, ms: number) => () => void;
  random?: () => number;
}): OfficeStore {
  return createOfficeStore({
    url: "ws://127.0.0.1:4280/ws",
    WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    ...(opts?.schedule !== undefined ? { schedule: opts.schedule } : {}),
    ...(opts?.random !== undefined ? { random: opts.random } : {}),
  });
}

function lastSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances.at(-1);
  if (socket === undefined) {
    throw new Error("아직 WebSocket이 만들어지지 않았다");
  }
  return socket;
}

beforeEach(() => {
  FakeWebSocket.instances = [];
});

describe("createOfficeStore", () => {
  it("첫 구독에서만 연결을 한 번 만든다", () => {
    const store = makeStore();
    const unsubA = store.subscribe(() => {});
    const unsubB = store.subscribe(() => {});

    expect(FakeWebSocket.instances).toHaveLength(1);

    unsubA();
    unsubB();
  });

  it("snapshot을 받으면 agents를 통째로 바꾸고 connection이 open이 된다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();

    ws.onopen?.();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });

    expect(store.getSnapshot()).toEqual({
      connection: "open",
      agents: [agentA],
    });
  });

  it("upsert로 새 key는 더해지고 같은 key는 바뀐다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });

    ws.onmessage?.({ data: JSON.stringify({ type: "upsert", agent: agentB }) });
    expect(store.getSnapshot().agents).toEqual([agentA, agentB]);

    const agentBChanged: AgentView = { ...agentB, bubble: "다 끝남" };
    ws.onmessage?.({
      data: JSON.stringify({ type: "upsert", agent: agentBChanged }),
    });
    expect(store.getSnapshot().agents).toEqual([agentA, agentBChanged]);
  });

  it("remove로 해당 key만 사라진다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA, agentB] }),
    });

    ws.onmessage?.({
      data: JSON.stringify({ type: "remove", key: agentA.key }),
    });

    expect(store.getSnapshot().agents).toEqual([agentB]);
  });

  it("바뀐 게 없으면 getSnapshot()이 같은 객체를 돌려준다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });

    const first = store.getSnapshot();
    const second = store.getSnapshot();
    expect(first).toBe(second);
  });

  it("close되면 reconnecting이 되고 random()*min(30000, 500*2^n) 지연으로 재연결을 예약한다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule, random: () => 0.5 });
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onopen?.();

    ws.close();

    expect(store.getSnapshot().connection).toBe("reconnecting");
    const reconnectCall = lastScheduledCall(calls);
    expect(reconnectCall.ms).toBe(0.5 * 500);
  });

  it("재연결 뒤에 받은 snapshot으로 agents가 교체된다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule, random: () => 0.5 });
    store.subscribe(() => {});
    const firstWs = lastSocket();
    firstWs.onopen?.();
    firstWs.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });

    firstWs.close();
    lastScheduledCall(calls).fn();

    expect(FakeWebSocket.instances).toHaveLength(2);
    const secondWs = lastSocket();
    secondWs.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentB] }),
    });

    expect(store.getSnapshot().agents).toEqual([agentB]);
  });

  it("마지막 구독 해제 뒤 지연이 지나면 연결을 닫는다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule });
    const unsubscribe = store.subscribe(() => {});
    const ws = lastSocket();

    unsubscribe();
    expect(ws.closeCalls).toBe(0);

    const closeCall = calls.find((call) => call.ms === 200);
    expect(closeCall).toBeDefined();
    closeCall?.fn();

    expect(ws.closeCalls).toBe(1);
  });
});
