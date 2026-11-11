import { afterEach, describe, expect, it } from "vitest";
import { request as httpRequest } from "node:http";
import { WebSocket } from "ws";
import { startServer, type RunningServer } from "./server.ts";

const running: RunningServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.close()));
});

/** websocket이 아닌 `Upgrade` 요청을 보내고, 어떤 응답이든 오면(해석 없이) 끝낸다. */
function sendNonWebSocketUpgrade(
  port: number,
  upgradeValue: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: "127.0.0.1",
        port,
        path: "/ws",
        method: "GET",
        headers: { connection: "Upgrade", upgrade: upgradeValue },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve());
      },
    );
    req.on("upgrade", () => resolve());
    req.on("error", reject);
    req.end();
  });
}

describe("startServer", () => {
  it("binds to 127.0.0.1 only", async () => {
    const s = await startServer(0);
    running.push(s);
    expect(s.host).toBe("127.0.0.1");
    expect(s.port).toBeGreaterThan(0);
  });

  // F12: 지금은 /events·/ws 경로가 있다 — 이 테스트는 그 둘이 아닌 경로(/)가
  // 404임을 본다("경로가 아예 없다"는 뜻이 아니다).
  it("정의되지 않은 경로(/)는 404", async () => {
    const s = await startServer(0);
    running.push(s);
    const res = await fetch(`http://127.0.0.1:${s.port}/`);
    expect(res.status).toBe(404);
  });

  it("ignores HOST env", async () => {
    process.env.HOST = "0.0.0.0";
    try {
      const s = await startServer(0);
      running.push(s);
      expect(s.host).toBe("127.0.0.1");
    } finally {
      delete process.env.HOST;
    }
  });

  it("rejects when the port is taken", async () => {
    const a = await startServer(0);
    running.push(a);
    await expect(startServer(a.port)).rejects.toMatchObject({
      code: "EADDRINUSE",
    });
  });

  it("WebSocket 연결이 열린 상태에서도 close()가 끝난다", async () => {
    const s = await startServer(0);
    running.push(s);
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: "http://127.0.0.1:4281",
    });
    await new Promise<void>((resolve, reject) => {
      ws.once("open", () => resolve());
      ws.once("error", reject);
    });

    await expect(s.close()).resolves.toBeUndefined();
  });

  it("websocket이 아닌 Upgrade 요청도 소켓이 안 남고, close()가 1초 안에 끝난다", async () => {
    const s = await startServer(0);

    await sendNonWebSocketUpgrade(s.port, "foo");

    const start = Date.now();
    await s.close();
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it("응답 없는 WS 클라이언트가 붙은 채여도 close()가 1초 안에 끝난다", async () => {
    const s = await startServer(0);
    const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, {
      origin: "http://127.0.0.1:4281",
    });
    await new Promise<void>((resolve, reject) => {
      ws.once("open", () => resolve());
      ws.once("error", reject);
    });

    // 서버가 보내는 close·ping 프레임을 전혀 처리하지 못하는 "응답 없는 클라이언트"를
    // 흉내낸다 — 밑바탕 소켓을 멈춰 들어오는 프레임을 아예 못 읽게 한다(ws 내부
    // `_socket`은 공개 타입이 없어 이 자리에서만 좁은 모양으로 접근한다).
    const unresponsive = ws as unknown as { _socket: { pause(): void } };
    unresponsive._socket.pause();

    const start = Date.now();
    await s.close();
    expect(Date.now() - start).toBeLessThan(1000);

    ws.terminate();
  });
});
