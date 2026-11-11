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
  subscribe(listener: () => void): () => void;
  getSnapshot(): OfficeSnapshot;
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
    const ws = new WebSocketCtor(opts.url);
    socket = ws;

    ws.onopen = () => {
      setConnection("open");
    };

    ws.onmessage = (event) => {
      const msg = parseScreenMessage(event.data as unknown);
      if (msg !== null) {
        applyMessage(msg);
      }
    };

    ws.onclose = () => {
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
    } else if (socket === null && cancelReconnectTimer === null) {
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
