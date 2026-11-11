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

// 실제 브라우저의 WebSocket.close()는 비동기라 onclose가 바로 오지 않는다.
// 이 가짜는 그 지연을 재현해 "버린 소켓의 늦은 이벤트" 경합을 테스트한다.
class AsyncCloseFakeWebSocket {
  static instances: AsyncCloseFakeWebSocket[] = [];
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closeCalls = 0;

  constructor(url: string) {
    this.url = url;
    AsyncCloseFakeWebSocket.instances.push(this);
  }

  close(): void {
    this.closeCalls += 1;
  }

  triggerClose(): void {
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
  AsyncCloseFakeWebSocket.instances = [];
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

  it("닫기 지연 안에 다시 구독하면 닫기가 취소되고 새 연결을 만들지 않는다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule });
    const unsubscribe = store.subscribe(() => {});
    const ws = lastSocket();

    unsubscribe();
    const closeCall = calls.find((call) => call.ms === 200);
    expect(closeCall).toBeDefined();
    expect(closeCall?.cancelled).toBe(false);

    store.subscribe(() => {});

    expect(closeCall?.cancelled).toBe(true);
    expect(ws.closeCalls).toBe(0);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  // F4: 리스너 0 → 닫기 지연 중 서버가 소켓을 닫음(listeners.size===0이라
  // onclose는 socket=null만 하고 조용히 리턴한다) → 그 지연 안에 재구독하면
  // 닫기 타이머는 취소되지만 socket이 이미 null이므로 새로 연결해야 한다.
  it("닫기 지연 중 서버가 소켓을 닫고 지연 안에 재구독하면 새 연결을 만든다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule });
    const unsubscribe = store.subscribe(() => {});
    const ws1 = lastSocket();
    ws1.onopen?.();
    expect(store.getSnapshot().connection).toBe("open");

    unsubscribe();
    const closeCall = calls.find((call) => call.ms === 200);
    expect(closeCall).toBeDefined();
    expect(closeCall?.cancelled).toBe(false);

    // 닫기 타이머가 울리기 전에 서버가 먼저 소켓을 닫는다.
    ws1.onclose?.();

    // 닫기 지연 안에 재구독한다.
    store.subscribe(() => {});

    expect(closeCall?.cancelled).toBe(true);
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(store.getSnapshot().connection).toBe("connecting");
  });

  it("닫은 뒤에는 재연결이 예약되지 않는다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule });
    const unsubscribe = store.subscribe(() => {});
    const ws = lastSocket();
    ws.onopen?.();

    unsubscribe();
    const closeCall = calls.find((call) => call.ms === 200);
    closeCall?.fn();

    expect(ws.closeCalls).toBe(1);
    // 닫기 타이머 하나뿐이고(calls[0]) 재연결 타이머가 추가로 예약되지 않는다.
    expect(calls).toHaveLength(1);
  });

  it("완전히 닫힌 뒤 다시 구독해 새로 연결하면 connection이 connecting으로 되돌아간다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule });
    const unsubscribe = store.subscribe(() => {});
    const ws1 = lastSocket();
    ws1.onopen?.();
    expect(store.getSnapshot().connection).toBe("open");

    unsubscribe();
    const closeCall = calls.find((call) => call.ms === 200);
    closeCall?.fn(); // 실제로 닫음(옛 "연결됨"은 아직 남아 있다)

    store.subscribe(() => {}); // 다시 구독 → 새 연결

    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(store.getSnapshot().connection).toBe("connecting");
  });

  it("버린 소켓(교체된 뒤)의 늦은 close·message·open은 모두 무시한다 — close()가 비동기인 경합 재현", () => {
    const { schedule, calls } = makeSchedule();
    const store = createOfficeStore({
      url: "ws://127.0.0.1:4280/ws",
      WebSocketImpl: AsyncCloseFakeWebSocket as unknown as typeof WebSocket,
      schedule,
    });

    const unsubscribe = store.subscribe(() => {});
    const ws1 = AsyncCloseFakeWebSocket.instances[0];
    if (ws1 === undefined) {
      throw new Error("ws1이 만들어지지 않았다");
    }
    ws1.onopen?.();
    expect(store.getSnapshot().connection).toBe("open");

    // 마지막 구독 해제 → shutdown이 ws1.close()를 부르지만, 실제
    // 브라우저처럼 onclose는 아직 오지 않는다(비동기).
    unsubscribe();
    const closeCall = calls.find((call) => call.ms === 200);
    closeCall?.fn();
    expect(ws1.closeCalls).toBe(1);

    // 그 사이 다시 구독 → 새 소켓(ws2)이 연결을 이어받는다.
    store.subscribe(() => {});
    const ws2 = AsyncCloseFakeWebSocket.instances[1];
    if (ws2 === undefined) {
      throw new Error("ws2가 만들어지지 않았다");
    }
    expect(store.getSnapshot().connection).toBe("connecting");
    const callsBeforeStaleEvents = calls.length;

    // 버린 ws1에서 늦게 온 message는 무시된다 — 스냅샷이 안 바뀐다.
    const beforeStaleMessage = store.getSnapshot();
    ws1.onmessage?.({
      data: JSON.stringify({ type: "upsert", agent: agentA }),
    });
    expect(store.getSnapshot()).toBe(beforeStaleMessage);

    // 버린 ws1에서 늦게 온 open도 무시된다 — connection이 그대로다.
    ws1.onopen?.();
    expect(store.getSnapshot().connection).toBe("connecting");

    // 버린 ws1에서 늦게 온 close도 무시된다 — 재연결이 예약되지 않는다.
    ws1.triggerClose();
    expect(calls).toHaveLength(callsBeforeStaleEvents);
    expect(store.getSnapshot().connection).toBe("connecting");
    expect(AsyncCloseFakeWebSocket.instances).toHaveLength(2);
  });

  it("두 번째 재연결 시도는 random()*min(30000, 500*2^1) 지연을 쓴다(n=1)", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule, random: () => 0.5 });
    store.subscribe(() => {});

    const ws1 = lastSocket();
    ws1.close(); // n=0 소비, 메시지 없음
    lastScheduledCall(calls).fn(); // 재연결 실행 → ws2

    const ws2 = lastSocket();
    ws2.close(); // n=1 소비(메시지를 못 받아 리셋 안 됨)

    const secondReconnectCall = lastScheduledCall(calls);
    expect(secondReconnectCall.ms).toBe(0.5 * 1000);
  });

  it("재연결 지연은 30000ms을 넘지 않는다(큰 n에서도 상한)", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule, random: () => 1 });
    store.subscribe(() => {});

    for (let i = 0; i < 6; i++) {
      lastSocket().close(); // n=0..5 소비
      lastScheduledCall(calls).fn(); // 재연결 실행
    }
    lastSocket().close(); // n=6 소비: 500*2^6=32000 → 상한 30000에 걸림

    const call = lastScheduledCall(calls);
    expect(call.ms).toBe(30_000);
  });

  it("메시지를 한 번 받으면 재연결 횟수가 0으로 되돌아간다", () => {
    const { schedule, calls } = makeSchedule();
    const store = makeStore({ schedule, random: () => 0.5 });
    store.subscribe(() => {});

    const ws1 = lastSocket();
    ws1.close(); // n=0 소비 → 다음 시도는 n=1이어야 하지만 메시지로 리셋됨
    lastScheduledCall(calls).fn();

    const ws2 = lastSocket();
    ws2.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [] }),
    });
    ws2.close(); // 리셋됐으니 다시 n=0

    const call = lastScheduledCall(calls);
    expect(call.ms).toBe(0.5 * 500);
  });

  it("모양이 틀린 upsert(bubble이 객체)는 버리고 앞 상태를 유지한다 — 다음 정상 메시지는 반영된다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });
    const before = store.getSnapshot();

    ws.onmessage?.({
      data: JSON.stringify({
        type: "upsert",
        agent: { ...agentB, bubble: { broken: true } },
      }),
    });
    expect(store.getSnapshot()).toBe(before);

    ws.onmessage?.({ data: JSON.stringify({ type: "upsert", agent: agentB }) });
    expect(store.getSnapshot().agents).toEqual([agentA, agentB]);
  });

  it("없는 key를 remove해도 agents가 그대로면 같은 객체를 돌려준다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });

    const before = store.getSnapshot();
    ws.onmessage?.({
      data: JSON.stringify({ type: "remove", key: "없는-key" }),
    });

    expect(store.getSnapshot()).toBe(before);
  });

  it("같은 connection 값이면 getSnapshot()이 같은 객체를 유지한다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onopen?.();
    const afterFirstOpen = store.getSnapshot();

    ws.onopen?.(); // 이미 open인데 또 open 이벤트가 온 경우

    expect(store.getSnapshot()).toBe(afterFirstOpen);
  });

  it("실제로 바뀌면 다른 객체를 돌려준다", () => {
    const store = makeStore();
    store.subscribe(() => {});
    const ws = lastSocket();
    ws.onmessage?.({
      data: JSON.stringify({ type: "snapshot", agents: [agentA] }),
    });
    const before = store.getSnapshot();

    ws.onmessage?.({ data: JSON.stringify({ type: "upsert", agent: agentB }) });

    expect(store.getSnapshot()).not.toBe(before);
  });
});
