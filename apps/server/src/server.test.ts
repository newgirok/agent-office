import { afterEach, describe, expect, it, vi } from "vitest";
import { request as httpRequest } from "node:http";
import { WebSocket } from "ws";
import type { AgentView } from "@agent-office/shared";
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

describe("RunningServer.subscribe", () => {
  const TOKEN = "t";

  async function startForSubscribe(): Promise<RunningServer> {
    const s = await startServer(0, { getToken: () => TOKEN });
    running.push(s);
    return s;
  }

  async function postSessionStart(port: number, sessionId: string) {
    const res = await fetch(`http://127.0.0.1:${port}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({
        hook_event_name: "SessionStart",
        session_id: sessionId,
        cwd: "/tmp",
        source: "startup",
      }),
    });
    expect(res.status).toBe(204);
  }

  it("등록 즉시 지금 목록([])으로 한 번 부른다", async () => {
    const s = await startForSubscribe();
    const calls: (readonly AgentView[])[] = [];
    s.subscribe((agents) => calls.push(agents));
    expect(calls).toEqual([[]]);
  });

  it("/events로 이벤트 하나 → 바뀐 뒤 전체 목록(행 하나)으로 부른다", async () => {
    const s = await startForSubscribe();
    const calls: (readonly AgentView[])[] = [];
    s.subscribe((agents) => calls.push(agents));
    await postSessionStart(s.port, "s1");
    expect(calls).toHaveLength(2);
    expect(calls[1]).toHaveLength(1);
    expect(calls[1]?.[0]?.key).toBe("s1");
  });

  it("해제한 뒤에는 부르지 않는다", async () => {
    const s = await startForSubscribe();
    const listener = vi.fn();
    const unsubscribe = s.subscribe(listener);
    unsubscribe();
    await postSessionStart(s.port, "s1");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("리스너가 던져도 서버는 계속 — 다음 이벤트도 처리하고 다른 리스너도 부른다", async () => {
    const s = await startForSubscribe();
    let thrown = 0;
    s.subscribe(() => {
      thrown += 1;
      throw new Error("listener boom");
    });
    const calls: (readonly AgentView[])[] = [];
    s.subscribe((agents) => calls.push(agents));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await postSessionStart(s.port, "s1");
      await postSessionStart(s.port, "s2");
    } finally {
      errorSpy.mockRestore();
    }
    expect(thrown).toBe(3); // 등록 즉시 1 + 이벤트 2
    expect(
      calls
        .at(-1)
        ?.map((a) => a.key)
        .sort(),
    ).toEqual(["s1", "s2"]);
  });

  it("리스너가 받은 목록·행을 고치려 해도 서버 상태는 그대로", async () => {
    const s = await startForSubscribe();
    s.subscribe((agents) => {
      const rows = agents as AgentView[];
      const first = rows[0];
      if (first !== undefined) {
        first.bubble = "변조";
      }
      rows.length = 0;
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await postSessionStart(s.port, "s1");
    } finally {
      errorSpy.mockRestore();
    }
    const seen: (readonly AgentView[])[] = [];
    s.subscribe((agents) => seen.push(agents));
    expect(seen[0]).toHaveLength(1);
    expect(seen[0]?.[0]?.bubble).not.toBe("변조");
  });
});
