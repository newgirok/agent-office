import { describe, expect, it, vi } from "vitest";
import type { AgentView, ScreenMessage } from "@agent-office/shared";
import { createApp } from "./app.ts";
import { createDropCounter, type DropCounter } from "./drop-counter.ts";
import { createOfficeState, type OfficeState } from "./state.ts";
import type { Hub } from "./ws-hub.ts";

const SERVER_PORT = 4280;
const WEB_PORT = 4281;
const TOKEN = "test-token";

const fakeAgent: AgentView = {
  key: "s1",
  sessionId: "s1",
  agentId: null,
  agentType: null,
  folder: "tmp",
  branch: null,
  status: "idle",
  waitingReason: null,
  activity: null,
  bubble: "쉬는 중",
  updatedAt: 1000,
  latencyMs: null,
};

// 기본 매개변수는 인자를 "안 줬을" 때만 적용되고(`undefined`), `null`을 그대로
// 넘기면(token: null 케이스) 적용되지 않는다 — `token?: ... = TOKEN` 식으로 옵션
// 객체의 `??` 기본값을 쓰면 `null`도 "없음"으로 오인된다(nullish).
function makeApp(token: string | null = TOKEN): {
  app: ReturnType<typeof createApp>;
  broadcastCalls: ScreenMessage[][];
  drops: DropCounter;
} {
  const broadcastCalls: ScreenMessage[][] = [];
  const state: OfficeState = {
    apply: () => [{ type: "upsert", agent: fakeAgent }],
    snapshot: () => [],
    sweep: () => [],
  };
  const hub: Hub = {
    add: vi.fn(),
    broadcast: (msgs) => broadcastCalls.push(msgs),
    closeAll: vi.fn(),
  };
  const drops = createDropCounter();
  const app = createApp({
    state,
    getToken: () => token,
    serverPort: SERVER_PORT,
    webPorts: [WEB_PORT],
    hub,
    now: () => 1000,
    drops,
  });
  return { app, broadcastCalls, drops };
}

const validEvent = {
  hook_event_name: "SessionStart",
  session_id: "s1",
  cwd: "/tmp",
  source: "startup",
};

function baseHeaders(): Record<string, string> {
  return {
    host: `127.0.0.1:${SERVER_PORT}`,
    "content-type": "application/json",
    authorization: `Bearer ${TOKEN}`,
  };
}

async function postEvents(
  app: ReturnType<typeof createApp>,
  headers: Record<string, string>,
  body: string,
): Promise<Response> {
  return app.request("/events", { method: "POST", headers, body });
}

describe("POST /events", () => {
  it("정상 요청 → 204, broadcast 1회, 본문 길이 0", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(
      app,
      baseHeaders(),
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    const body = await res.arrayBuffer();
    expect(body.byteLength).toBe(0);
    expect(broadcastCalls).toHaveLength(1);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("Origin이 있으면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(
      app,
      { ...baseHeaders(), origin: "http://evil.com" },
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it("Host가 다르면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(
      app,
      { ...baseHeaders(), host: "evil.com:4280" },
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it("content-type이 JSON이 아니면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(
      app,
      { ...baseHeaders(), "content-type": "text/plain" },
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it("content-type 헤더가 전혀 없으면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const headers = baseHeaders();
    delete headers["content-type"];
    const res = await postEvents(app, headers, JSON.stringify(validEvent));
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it.each(["application/jsonx", "application/json-patch+json"])(
    "content-type이 %s처럼 접두사만 같으면 204, broadcast 없음",
    async (contentType) => {
      const { app, broadcastCalls } = makeApp();
      const res = await postEvents(
        app,
        { ...baseHeaders(), "content-type": contentType },
        JSON.stringify(validEvent),
      );
      expect(res.status).toBe(204);
      expect(broadcastCalls).toHaveLength(0);
    },
  );

  it("content-type이 대소문자·매개변수가 달라도(Application/JSON; charset=utf-8) 받는다", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(
      app,
      { ...baseHeaders(), "content-type": "Application/JSON; charset=utf-8" },
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(1);
  });

  it("authorization 헤더가 없으면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const headers = baseHeaders();
    delete headers.authorization;
    const res = await postEvents(app, headers, JSON.stringify(validEvent));
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it("토큰이 틀리면 204, broadcast 없음, drops.take()에 token: 1", async () => {
    const { app, broadcastCalls, drops } = makeApp();
    const res = await postEvents(
      app,
      { ...baseHeaders(), authorization: "Bearer wrong-token" },
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
    expect(drops.take()).toEqual({ token: 1 });
  });

  it("512KiB 본문(허용 키 + 큰 tool_response)의 유효한 PostToolUse → 204, 상태가 갱신됨", async () => {
    const state = createOfficeState({ branchOf: () => null });
    const hub: Hub = { add: vi.fn(), broadcast: vi.fn(), closeAll: vi.fn() };
    const drops = createDropCounter();
    const app = createApp({
      state,
      getToken: () => TOKEN,
      serverPort: SERVER_PORT,
      webPorts: [WEB_PORT],
      hub,
      now: () => 1000,
      drops,
    });
    const big = {
      hook_event_name: "PostToolUse",
      session_id: "s1",
      cwd: "/tmp",
      tool_name: "Read",
      tool_use_id: "t1",
      tool_response: "a".repeat(512 * 1024),
    };
    const res = await postEvents(app, baseHeaders(), JSON.stringify(big));
    expect(res.status).toBe(204);
    expect(state.snapshot()).toHaveLength(1);
    expect(state.snapshot()[0]?.key).toBe("s1");
  });

  // hono의 bodyLimit은 `content-length > maxSize`일 때만 거부한다(같으면 통과) —
  // 정확히 1MiB(경계)는 받아들여진다.
  it("정확히 1MiB 본문의 유효한 이벤트 → 204, 상태가 갱신됨", async () => {
    const state = createOfficeState({ branchOf: () => null });
    const hub: Hub = { add: vi.fn(), broadcast: vi.fn(), closeAll: vi.fn() };
    const drops = createDropCounter();
    const app = createApp({
      state,
      getToken: () => TOKEN,
      serverPort: SERVER_PORT,
      webPorts: [WEB_PORT],
      hub,
      now: () => 1000,
      drops,
    });
    const ONE_MIB = 1024 * 1024;
    const fixedLen = JSON.stringify({ ...validEvent, cwd: "/" }).length;
    const padLength = ONE_MIB - fixedLen;
    const exact = { ...validEvent, cwd: "/" + "a".repeat(padLength) };
    const body = JSON.stringify(exact);
    expect(body.length).toBe(ONE_MIB);
    const res = await postEvents(app, baseHeaders(), body);
    expect(res.status).toBe(204);
    expect(state.snapshot()).toHaveLength(1);
  });

  it("1MiB를 1바이트라도 넘으면 204, broadcast 없음, drops.take()에 body-limit: 1", async () => {
    const { app, broadcastCalls, drops } = makeApp();
    const ONE_MIB = 1024 * 1024;
    const fixedLen = JSON.stringify({ ...validEvent, cwd: "/" }).length;
    const padLength = ONE_MIB + 1 - fixedLen;
    const big = { ...validEvent, cwd: "/" + "a".repeat(padLength) };
    const body = JSON.stringify(big);
    expect(body.length).toBe(ONE_MIB + 1);
    const res = await postEvents(app, baseHeaders(), body);
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
    expect(drops.take()).toEqual({ "body-limit": 1 });
  });

  it("JSON이 아니면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(app, baseHeaders(), "이것은 JSON이 아니다");
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it("스키마가 틀리면 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp();
    const res = await postEvents(
      app,
      baseHeaders(),
      JSON.stringify({ hook_event_name: "NotReal", session_id: "s1" }),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  it("session_id가 129자면 204, broadcast 없음, drops.take()에 schema: 1, 서버는 계속 돈다", async () => {
    const { app, broadcastCalls, drops } = makeApp();
    const tooLong = { ...validEvent, session_id: "a".repeat(129) };
    const res = await postEvents(app, baseHeaders(), JSON.stringify(tooLong));
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
    expect(drops.take()).toEqual({ schema: 1 });

    const res2 = await postEvents(
      app,
      baseHeaders(),
      JSON.stringify(validEvent),
    );
    expect(res2.status).toBe(204);
    expect(broadcastCalls).toHaveLength(1);
  });

  it("token이 null이면(설치 전) 정상 요청도 204, broadcast 없음", async () => {
    const { app, broadcastCalls } = makeApp(null);
    const res = await postEvents(
      app,
      baseHeaders(),
      JSON.stringify(validEvent),
    );
    expect(res.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);
  });

  // F5: getToken은 요청마다 불린다 — 서버가 먼저 떠서 처음엔 null이었다가(설치 전)
  // 나중에 토큰이 생기면, 재시작 없이 그 다음 요청부터 바로 통과해야 한다.
  it("getToken이 처음엔 null이었다가 나중에 값을 돌려주면 재시작 없이 다음 요청부터 통과한다", async () => {
    const broadcastCalls: ScreenMessage[][] = [];
    const state: OfficeState = {
      apply: () => [{ type: "upsert", agent: fakeAgent }],
      snapshot: () => [],
      sweep: () => [],
    };
    const hub: Hub = {
      add: vi.fn(),
      broadcast: (msgs) => broadcastCalls.push(msgs),
      closeAll: vi.fn(),
    };
    let currentToken: string | null = null;
    const app = createApp({
      state,
      getToken: () => currentToken,
      serverPort: SERVER_PORT,
      webPorts: [WEB_PORT],
      hub,
      now: () => 1000,
      drops: createDropCounter(),
    });

    const first = await postEvents(
      app,
      baseHeaders(),
      JSON.stringify(validEvent),
    );
    expect(first.status).toBe(204);
    expect(broadcastCalls).toHaveLength(0);

    currentToken = TOKEN; // 설치기가 뒤늦게 토큰 파일을 만든 상황을 흉내낸다.

    const second = await postEvents(
      app,
      baseHeaders(),
      JSON.stringify(validEvent),
    );
    expect(second.status).toBe(204);
    expect(broadcastCalls).toHaveLength(1);
  });
});

describe("GET /ws", () => {
  it("허용되지 않은 Origin이면 403", async () => {
    const { app } = makeApp();
    const res = await app.request("/ws", {
      headers: {
        host: `127.0.0.1:${SERVER_PORT}`,
        origin: "http://evil.com",
      },
    });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("Origin 헤더가 없으면 403", async () => {
    const { app } = makeApp();
    const res = await app.request("/ws", {
      headers: { host: `127.0.0.1:${SERVER_PORT}` },
    });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("Host가 틀리면(Origin은 맞아도) 403", async () => {
    const { app } = makeApp();
    const res = await app.request("/ws", {
      headers: {
        host: "evil.com:4280",
        origin: `http://127.0.0.1:${WEB_PORT}`,
      },
    });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("그 밖의 경로", () => {
  it("/other → 404", async () => {
    const { app } = makeApp();
    const res = await app.request("/other", {
      headers: { host: `127.0.0.1:${SERVER_PORT}` },
    });
    expect(res.status).toBe(404);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
