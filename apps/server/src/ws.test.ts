import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { startServer, type RunningServer } from "./server.ts";

const WEB_PORT = 4281;
const TOKEN = "t";

const running: RunningServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.close()));
});

async function startTestServer(): Promise<RunningServer> {
  const s = await startServer(0, {
    getToken: () => TOKEN,
    webPort: WEB_PORT,
  });
  running.push(s);
  return s;
}

function waitForMessage(ws: WebSocket, timeoutMs = 2000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("message를 기다리다 시간이 지남"));
    }, timeoutMs);
    ws.once("message", (data: Buffer) => {
      clearTimeout(timer);
      try {
        resolve(JSON.parse(data.toString()));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
    ws.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe("GET /ws", () => {
  it("허용 Origin(127.0.0.1)으로 연결하면 첫 메시지가 snapshot", async () => {
    const s = await startTestServer();
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: `http://127.0.0.1:${WEB_PORT}`,
    });
    const msg = await waitForMessage(ws);
    expect((msg as { type: string }).type).toBe("snapshot");
    ws.close();
  });

  it("허용 Origin(localhost)으로 연결해도 된다", async () => {
    const s = await startTestServer();
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: `http://localhost:${WEB_PORT}`,
    });
    const msg = await waitForMessage(ws);
    expect((msg as { type: string }).type).toBe("snapshot");
    ws.close();
  });

  it("허용되지 않은 Origin은 unexpected-response 403으로 거절된다", async () => {
    const s = await startTestServer();
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: "http://evil.com",
    });
    const statusCode = await new Promise<number | undefined>((resolve) => {
      ws.once("unexpected-response", (_req, res) => {
        resolve(res.statusCode);
      });
    });
    expect(statusCode).toBe(403);
  });

  it("POST된 이벤트가 연결된 클라이언트에 upsert로 도착한다(500ms 안)", async () => {
    const s = await startTestServer();
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: `http://127.0.0.1:${WEB_PORT}`,
    });
    await waitForMessage(ws); // 연결 직후 snapshot을 받는다.

    const upsertPromise = waitForMessage(ws, 500);

    const res = await fetch(`http://127.0.0.1:${s.port}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/tmp",
        source: "startup",
      }),
    });
    expect(res.status).toBe(204);

    const msg = await upsertPromise;
    expect((msg as { type: string }).type).toBe("upsert");

    ws.close();
  });
});

describe("startServer — 빈 토큰", () => {
  it('startServer(0, { getToken: () => "" })는 토큰 없음처럼 모든 이벤트를 버린다(상태도 안 바뀜)', async () => {
    const s = await startServer(0, {
      getToken: () => "",
      webPort: WEB_PORT,
    });
    running.push(s);

    const res = await fetch(`http://127.0.0.1:${s.port}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer ",
      },
      body: JSON.stringify({
        hook_event_name: "SessionStart",
        session_id: "empty-token-s1",
        cwd: "/tmp",
        source: "startup",
      }),
    });
    expect(res.status).toBe(204);

    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: `http://127.0.0.1:${WEB_PORT}`,
    });
    const snapshot = await waitForMessage(ws);
    expect(snapshot).toEqual({ type: "snapshot", agents: [] });
    ws.close();
  });
});
