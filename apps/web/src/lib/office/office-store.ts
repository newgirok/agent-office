/**
 * 화면 WebSocket 스토어 — 설계 §4.6.
 *
 * React 밖의 순수 모듈. 첫 구독 때 서버에 연결하고, 마지막 구독 해제 뒤 잠시
 * 기다려 닫는다(StrictMode의 이중 마운트를 흡수). `close`에서만 재연결하며
 * 지연은 full jitter(`random() * min(30초, 500ms·2^n)`), 처음 받는 메시지에서
 * n을 0으로 되돌린다. `snapshot`은 agents를 통째로 바꾸고, `upsert`·`remove`는
 * 기존 목록에 반영한다. 내용이 바뀔 때만 새 스냅샷 객체를 만든다
 * (`useSyncExternalStore`가 그 동일성으로 다시 그릴지 판단한다).
 */

import type {
  AgentView,
  ScreenMessage,
} from "@agent-office/shared/screen";

export interface OfficeSnapshot {
  connection: "connecting" | "open" | "reconnecting";
  agents: readonly AgentView[];
}

export interface OfficeStore {
  // 메서드 축약형(`subscribe(...)`)이 아니라 함수 타입 프로퍼티로 선언한다 —
  // 그래야 `props.store.subscribe`를 값으로 꺼내 써도 묶이지 않은(`this`) 메서드로
  // 보지 않고(`@typescript-eslint/unbound-method` 없음), 매 렌더 같은 함수
  // 레퍼런스를 돌려줘 `useSyncExternalStore`가 안정된 구독 함수를 쓸 수 있다.
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => OfficeSnapshot;
}

const CLOSE_GRACE_MS = 200;
const MAX_RECONNECT_DELAY_MS = 30_000;
const BASE_RECONNECT_DELAY_MS = 500;

function defaultSchedule(fn: () => void, ms: number): () => void {
  const id = setTimeout(fn, ms);
  return () => {
    clearTimeout(id);
  };
}

function parseScreenMessage(raw: unknown): ScreenMessage | null {
  if (typeof raw !== "string") {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const type = (data as { type?: unknown }).type;
  if (type === "snapshot" || type === "upsert" || type === "remove") {
    return data as ScreenMessage;
  }
  return null;
}

export function createOfficeStore(opts: {
  url: string;
  WebSocketImpl?: typeof WebSocket;
  random?: () => number;
  schedule?: (fn: () => void, ms: number) => () => void;
}): OfficeStore {
  const WebSocketCtor = opts.WebSocketImpl ?? WebSocket;
  const random = opts.random ?? Math.random;
  const schedule = opts.schedule ?? defaultSchedule;

  const listeners = new Set<() => void>();
  let snapshot: OfficeSnapshot = { connection: "connecting", agents: [] };
  let socket: WebSocket | null = null;
  let reconnectAttempt = 0;
  let gotMessage = false;
  let cancelCloseTimer: (() => void) | null = null;
  let cancelReconnectTimer: (() => void) | null = null;

  function setSnapshot(next: OfficeSnapshot): void {
    snapshot = next;
    for (const listener of listeners) {
      listener();
    }
  }

  function setConnection(connection: OfficeSnapshot["connection"]): void {
    if (snapshot.connection === connection) {
      return;
    }
    setSnapshot({ connection, agents: snapshot.agents });
  }

  function applyMessage(msg: ScreenMessage): void {
    if (!gotMessage) {
      gotMessage = true;
      reconnectAttempt = 0;
    }
    if (msg.type === "snapshot") {
      setSnapshot({ connection: "open", agents: msg.agents });
      return;
    }
    if (msg.type === "upsert") {
      const index = snapshot.agents.findIndex((a) => a.key === msg.agent.key);
      const agents =
        index === -1
          ? [...snapshot.agents, msg.agent]
          : snapshot.agents.map((a, i) => (i === index ? msg.agent : a));
      setSnapshot({ connection: snapshot.connection, agents });
      return;
    }
    const agents = snapshot.agents.filter((a) => a.key !== msg.key);
    if (agents.length === snapshot.agents.length) {
      return;
    }
    setSnapshot({ connection: snapshot.connection, agents });
  }

  function connect(): void {
    gotMessage = false;
    // 완전히 닫힌 뒤 새로 구독해 다시 연결할 때는(재연결 대기 중이 아니라면)
    // 옛 "연결됨"이 남지 않게 "연결 중"으로 되돌린다. 재연결 시도(이미
    // "다시 연결 중")는 그 표시를 그대로 유지한다.
    if (snapshot.connection !== "reconnecting") {
      setConnection("connecting");
    }
    const ws = new WebSocketCtor(opts.url);
    socket = ws;

    ws.onopen = () => {
      // 이 사이에 다른 소켓으로 바뀌었으면(버린 소켓) 무시한다.
      if (socket !== ws) {
        return;
      }
      setConnection("open");
    };

    ws.onmessage = (event) => {
      if (socket !== ws) {
        return;
      }
      const msg = parseScreenMessage(event.data as unknown);
      if (msg !== null) {
        applyMessage(msg);
      }
    };

    ws.onclose = () => {
      // close()는 비동기라 이미 다른 소켓으로 바뀐 뒤(버린 소켓이 된 뒤)
      // 늦게 올 수 있다 — 그러면 이 소켓의 close는 더 이상 유효하지 않다.
      if (socket !== ws) {
        return;
      }
      socket = null;
      if (listeners.size === 0) {
        return;
      }
      setConnection("reconnecting");
      const attempt = reconnectAttempt;
      reconnectAttempt = attempt + 1;
      const delayMs =
        random() *
        Math.min(
          MAX_RECONNECT_DELAY_MS,
          BASE_RECONNECT_DELAY_MS * 2 ** attempt,
        );
      cancelReconnectTimer = schedule(() => {
        cancelReconnectTimer = null;
        connect();
      }, delayMs);
    };
  }

  function shutdown(): void {
    if (cancelReconnectTimer !== null) {
      cancelReconnectTimer();
      cancelReconnectTimer = null;
    }
    const ws = socket;
    socket = null;
    ws?.close();
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    if (cancelCloseTimer !== null) {
      cancelCloseTimer();
      cancelCloseTimer = null;
    }
    // 닫기 지연 타이머를 취소한 뒤에도(또는 처음부터 타이머가 없었어도) socket이
    // 이미 null이고 재연결 타이머도 없으면(서버가 닫기 지연 중에 먼저 소켓을
    // 닫아버린 경우 등) 새로 연결해야 한다 — else-if로 묶으면 "타이머를
    // 취소했다"는 사실 때문에 이 경우를 건너뛰어 영영 연결을 못 하게 된다.
    if (socket === null && cancelReconnectTimer === null) {
      connect();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        cancelCloseTimer = schedule(() => {
          cancelCloseTimer = null;
          shutdown();
        }, CLOSE_GRACE_MS);
      }
    };
  }

  function getSnapshot(): OfficeSnapshot {
    return snapshot;
  }

  return { subscribe, getSnapshot };
}
