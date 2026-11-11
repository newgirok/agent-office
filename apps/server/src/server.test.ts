import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { startServer, type RunningServer } from "./server.ts";

const running: RunningServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.close()));
});

describe("startServer", () => {
  it("binds to 127.0.0.1 only", async () => {
    const s = await startServer(0);
    running.push(s);
    expect(s.host).toBe("127.0.0.1");
    expect(s.port).toBeGreaterThan(0);
  });

  it("has no routes yet", async () => {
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
    await new Promise<void>((resolve) => {
      ws.once("open", () => resolve());
      ws.once("unexpected-response", () => resolve());
      ws.once("error", () => resolve());
    });

    await expect(s.close()).resolves.toBeUndefined();
  });
});
