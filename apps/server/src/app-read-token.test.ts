import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
import { createDropCounter, type DropCounter } from "./drop-counter.ts";
import type { Hub } from "./ws-hub.ts";

const SERVER_PORT = 4280;
const WEB_PORT = 4281;
const READ_TOKEN = "read-token-for-test";

function makeApp(readToken: string | undefined): {
  app: ReturnType<typeof createApp>;
  drops: DropCounter;
} {
  const hub: Hub = { add: vi.fn(), broadcast: vi.fn(), closeAll: vi.fn() };
  const drops = createDropCounter();
  const app = createApp({
    state: { apply: () => [], snapshot: () => [], sweep: () => [] },
    getToken: () => "hook-token",
    serverPort: SERVER_PORT,
    webPorts: [WEB_PORT],
    readToken,
    hub,
    now: () => 1000,
    drops,
  });
  return { app, drops };
}

function wsHeaders(): Record<string, string> {
  return {
    host: `127.0.0.1:${SERVER_PORT}`,
    origin: `http://127.0.0.1:${WEB_PORT}`,
  };
}

describe("GET /ws — 읽기 토큰", () => {
  it("토큰 쿼리가 없으면 403(본문 없음), ws-token 1", async () => {
    const { app, drops } = makeApp(READ_TOKEN);
    const res = await app.request("/ws", { headers: wsHeaders() });
    expect(res.status).toBe(403);
    expect((await res.arrayBuffer()).byteLength).toBe(0);
    expect(drops.take()).toEqual({ "ws-token": 1 });
  });

  it("토큰이 틀리면 403, ws-token 1", async () => {
    const { app, drops } = makeApp(READ_TOKEN);
    const res = await app.request("/ws?token=wrong", { headers: wsHeaders() });
    expect(res.status).toBe(403);
    expect(drops.take()).toEqual({ "ws-token": 1 });
  });

  it("토큰이 비어 있으면(?token=) 403, ws-token 1", async () => {
    const { app, drops } = makeApp(READ_TOKEN);
    const res = await app.request("/ws?token=", { headers: wsHeaders() });
    expect(res.status).toBe(403);
    expect(drops.take()).toEqual({ "ws-token": 1 });
  });

  it("Origin이 틀리면 토큰이 맞아도 403 — 토큰은 보지도 않는다(ws-token 안 셈)", async () => {
    const { app, drops } = makeApp(READ_TOKEN);
    const res = await app.request(`/ws?token=${READ_TOKEN}`, {
      headers: { ...wsHeaders(), origin: "http://evil.com" },
    });
    expect(res.status).toBe(403);
    expect(drops.take()).toEqual({});
  });

  it("Host가 틀리면 토큰이 맞아도 403 — ws-token 안 셈", async () => {
    const { app, drops } = makeApp(READ_TOKEN);
    const res = await app.request(`/ws?token=${READ_TOKEN}`, {
      headers: { ...wsHeaders(), host: "evil.com:4280" },
    });
    expect(res.status).toBe(403);
    expect(drops.take()).toEqual({});
  });

  it("readToken이 없으면 토큰 검사를 하지 않는다(지금 동작) — ws-token 안 셈", async () => {
    const { app, drops } = makeApp(undefined);
    // app.request에는 실제 소켓이 없어 업그레이드까지는 못 간다 — 경비를 통과해
    // 403이 아닌 것만 본다(실제 업그레이드는 ws.test.ts).
    const res = await app.request("/ws", { headers: wsHeaders() });
    expect(res.status).not.toBe(403);
    expect(drops.take()).toEqual({});
  });
});
