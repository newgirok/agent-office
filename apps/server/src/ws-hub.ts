/**
 * 화면으로 중계 — 설계 §4.4 "중계".
 *
 * 연결마다 `bufferedAmount`가 한도(기본 1MiB)를 넘으면 쌓아 두지 않고 `close(1013)`로
 * 끊는다(화면이 다시 붙으면 스냅샷부터 받는다). 30초마다 ping을 보내고, 지난 ping에
 * pong이 없던 연결은 `terminate()`한다.
 */

import { WebSocket } from "ws";
import type { ScreenMessage } from "@agent-office/shared";

export interface Hub {
  add(ws: WebSocket): void;
  broadcast(msgs: ScreenMessage[]): void;
  closeAll(): void;
}

const DEFAULT_MAX_BUFFERED_BYTES = 1024 * 1024;
const DEFAULT_HEARTBEAT_MS = 30_000;

export function createHub(opts?: {
  maxBufferedBytes?: number;
  heartbeatMs?: number;
}): Hub {
  const maxBufferedBytes = opts?.maxBufferedBytes ?? DEFAULT_MAX_BUFFERED_BYTES;
  const heartbeatMs = opts?.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;

  const clients = new Set<WebSocket>();
  const alive = new Map<WebSocket, boolean>();

  const heartbeat = setInterval(() => {
    for (const ws of clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    }
  }, heartbeatMs);
  heartbeat.unref();

  return {
    add(ws: WebSocket): void {
      clients.add(ws);
      alive.set(ws, true);
      ws.on("pong", () => {
        alive.set(ws, true);
      });
      ws.on("close", () => {
        clients.delete(ws);
        alive.delete(ws);
      });
    },

    broadcast(msgs: ScreenMessage[]): void {
      if (msgs.length === 0) {
        return;
      }
      const payloads = msgs.map((msg) => JSON.stringify(msg));
      for (const ws of clients) {
        if (ws.readyState !== WebSocket.OPEN) {
          continue;
        }
        if (ws.bufferedAmount > maxBufferedBytes) {
          ws.close(1013);
          continue;
        }
        for (const payload of payloads) {
          ws.send(payload);
        }
      }
    },

    closeAll(): void {
      clearInterval(heartbeat);
      // `close()`는 상대가 close 핸드셰이크에 응답할 때까지(응답 안 하면 기본 30초)
      // 기다린다 — 서버를 끄는 자리이므로 기다리지 않고 바로 소켓을 끊는다.
      for (const ws of clients) {
        ws.terminate();
      }
      clients.clear();
      alive.clear();
    },
  };
}
