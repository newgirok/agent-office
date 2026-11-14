import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ScreenMessage } from "@agent-office/shared";
import { createApp } from "./app.ts";
import { createDropCounter } from "./drop-counter.ts";
import type { Hub } from "./ws-hub.ts";

const SERVER_PORT = 4280;
const TOKEN = "hook-token";
const HOST = `127.0.0.1:${SERVER_PORT}`;

// base/
//   secret          ← 화면 폴더 밖 — 절대 나가면 안 된다
//   package.json    ← 화면 폴더 밖
//   web/            ← staticDir
//     index.html
//     assets/a.js
let base = "";
let webDir = "";

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "agent-office-static-"));
  webDir = join(base, "web");
  mkdirSync(join(webDir, "assets"), { recursive: true });
  writeFileSync(join(webDir, "index.html"), "<!doctype html><p>office</p>");
  writeFileSync(join(webDir, "assets", "a.js"), "console.log(1);");
  writeFileSync(join(base, "secret"), "SECRET");
  writeFileSync(join(base, "package.json"), "{}");
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

function makeApp(staticDir: string | undefined): {
  app: ReturnType<typeof createApp>;
  broadcastCalls: ScreenMessage[][];
} {
  const broadcastCalls: ScreenMessage[][] = [];
  const hub: Hub = {
    add: vi.fn(),
    broadcast: (msgs) => broadcastCalls.push(msgs),
    closeAll: vi.fn(),
  };
  const app = createApp({
    state: { apply: () => [], snapshot: () => [], sweep: () => [] },
    getToken: () => TOKEN,
    serverPort: SERVER_PORT,
    webPorts: [SERVER_PORT],
    staticDir,
    hub,
    now: () => 1000,
    drops: createDropCounter(),
  });
  return { app, broadcastCalls };
}

function get(
  app: ReturnType<typeof createApp>,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  return Promise.resolve(
    app.request(path, { ...init, headers: { host: HOST } }),
  );
}

describe("정적 화면 — staticDir 있음", () => {
  it("GET / → index.html 200", async () => {
    const { app } = makeApp(webDir);
    const res = await get(app, "/");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await res.text()).toBe("<!doctype html><p>office</p>");
  });

  it("GET / 응답에 보안 헤더 셋(nosniff·no-cache·frame-ancestors 'none')", async () => {
    const { app } = makeApp(webDir);
    const res = await get(app, "/");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(res.headers.get("content-security-policy")).toBe(
      "frame-ancestors 'none'",
    );
  });

  it("콜론이 든 경로(NTFS 대체 스트림 등) → 404", async () => {
    const { app } = makeApp(webDir);
    for (const path of [
      "/index.html::$DATA",
      "/index.html:x",
      "/assets/a.js:",
    ]) {
      const res = await get(app, path);
      expect(res.status, path).toBe(404);
    }
  });

  it("GET /assets/a.js → 200", async () => {
    const { app } = makeApp(webDir);
    const res = await get(app, "/assets/a.js");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("console.log(1);");
  });

  it("HEAD / → 200, 본문 없음", async () => {
    const { app } = makeApp(webDir);
    const res = await get(app, "/", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it.each([
    "/..%2f..%2fpackage.json",
    "/..%2fsecret",
    "/%2e%2e/secret",
    "/%2e%2e%2fsecret",
    "/..%5csecret",
    "/../secret",
    "/assets/../../secret",
    "/secret",
    "/package.json",
  ])("폴더 밖 경로 %s → 404", async (path) => {
    const { app } = makeApp(webDir);
    const res = await get(app, path);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain("SECRET");
  });

  it("절대 경로를 붙인 요청(/<드라이브·루트 경로>/secret) → 404", async () => {
    const { app } = makeApp(webDir);
    const absolute = join(base, "secret").replaceAll("\\", "/");
    const res = await get(app, `/${absolute}`);
    expect(res.status).toBe(404);
  });

  it("없는 파일 → 404", async () => {
    const { app } = makeApp(webDir);
    const res = await get(app, "/nope.js");
    expect(res.status).toBe(404);
  });

  it("Host가 틀리면 403 — DNS 리바인딩(S2)", async () => {
    const { app } = makeApp(webDir);
    const res = await app.request("/", { headers: { host: "evil.com:4280" } });
    expect(res.status).toBe(403);
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it("POST /events는 그대로 204, 중계됨", async () => {
    const { app, broadcastCalls } = makeApp(webDir);
    const res = await app.request("/events", {
      method: "POST",
      headers: {
        host: HOST,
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
    expect((await res.arrayBuffer()).byteLength).toBe(0);
    expect(broadcastCalls).toHaveLength(1);
  });

  it("POST /는 정적으로 받지 않는다 → 404", async () => {
    const { app } = makeApp(webDir);
    const res = await app.request("/", {
      method: "POST",
      headers: { host: HOST },
    });
    expect(res.status).toBe(404);
  });
});

describe("정적 화면 — staticDir 없음", () => {
  it("GET / → 404(지금 동작)", async () => {
    const { app } = makeApp(undefined);
    const res = await get(app, "/");
    expect(res.status).toBe(404);
  });
});
