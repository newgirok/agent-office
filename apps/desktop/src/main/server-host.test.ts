import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunningServer } from "@agent-office/server";
import {
  classifyStartError,
  startEmbeddedServer,
  type ServerHostState,
} from "./server-host.ts";

const READ_TOKEN = "a".repeat(64);
const HOOK_TOKEN = "hook-token-for-test";

describe("classifyStartError", () => {
  it("EADDRINUSE면 port-in-use", () => {
    expect(classifyStartError({ code: "EADDRINUSE" }, 4280)).toEqual({
      kind: "port-in-use",
      port: 4280,
    });
  });

  it("그 밖의 에러는 failed — 고정 문구, 에러 원문은 넣지 않는다", () => {
    const secret = "EACCES C:\\Users\\someone\\secret-folder";
    const results: ServerHostState[] = [
      classifyStartError(
        Object.assign(new Error(secret), { code: "EACCES" }),
        4280,
      ),
      classifyStartError(new Error(secret), 4280),
      classifyStartError(secret, 4280),
      classifyStartError(null, 4280),
      classifyStartError({ code: 1 }, 4280),
    ];
    for (const state of results) {
      expect(state.kind).toBe("failed");
      expect(JSON.stringify(state)).not.toContain("secret");
      expect(JSON.stringify(state)).not.toContain("EACCES");
    }
    expect(new Set(results.map((s) => JSON.stringify(s))).size).toBe(1);
  });
});

/** 비어 있는 포트 하나를 얻는다 — 0으로 열어 배정된 포트를 읽고 닫는다. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port =
        typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

/** `/ws`에 WebSocket 업그레이드를 청해 결과 상태 코드를 본다(101이면 업그레이드). */
function upgradeStatus(port: number, path: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request({
      host: "127.0.0.1",
      port,
      path,
      headers: {
        connection: "Upgrade",
        upgrade: "websocket",
        "sec-websocket-version": "13",
        "sec-websocket-key": Buffer.from("0123456789abcdef").toString("base64"),
        origin: `http://127.0.0.1:${port}`,
      },
    });
    req.on("upgrade", (res, socket) => {
      socket.destroy();
      resolve(res.statusCode ?? 0);
    });
    req.on("response", (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
}

describe("startEmbeddedServer", () => {
  let tempDir: string;
  let staticDir: string;
  let tokenHome: string;
  const running: RunningServer[] = [];
  const blockers: Server[] = [];

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "agent-office-desktop-"));
    staticDir = join(tempDir, "web");
    tokenHome = join(tempDir, "home");
    mkdirSync(staticDir);
    mkdirSync(tokenHome);
  });

  afterEach(async () => {
    await Promise.all(running.splice(0).map((s) => s.close()));
    await Promise.all(
      blockers.splice(0).map((b) => new Promise((r) => b.close(() => r(null)))),
    );
    rmSync(tempDir, { recursive: true, force: true });
  });

  async function start(port: number) {
    const result = await startEmbeddedServer({
      port,
      staticDir,
      readToken: READ_TOKEN,
      tokenHome,
    });
    if (result.running !== null) {
      running.push(result.running);
    }
    return result;
  }

  it("뜨면 running 상태와 실제 포트", async () => {
    const port = await freePort();
    const { state, running: server } = await start(port);
    expect(state).toEqual({ kind: "running", port });
    expect(server?.port).toBe(port);
  });

  it("토큰 없이 /ws → 403, 틀린 토큰 → 403, 맞는 토큰 → 업그레이드(101)", async () => {
    const port = await freePort();
    await start(port);
    expect(await upgradeStatus(port, "/ws")).toBe(403);
    expect(await upgradeStatus(port, `/ws?token=${"b".repeat(64)}`)).toBe(403);
    expect(await upgradeStatus(port, `/ws?token=${READ_TOKEN}`)).toBe(101);
  });

  it("staticDir의 화면 파일을 /에 내보낸다", async () => {
    writeFileSync(join(staticDir, "index.html"), "<p>office</p>");
    const port = await freePort();
    await start(port);
    const res = await fetch(`http://127.0.0.1:${port}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<p>office</p>");
  });

  it("hook 토큰은 tokenHome/token 파일에서 읽는다", async () => {
    writeFileSync(join(tokenHome, "token"), `${HOOK_TOKEN}\n`);
    const port = await freePort();
    const { running: server } = await start(port);
    const keys: string[][] = [];
    server?.subscribe((agents) => keys.push(agents.map((a) => a.key)));
    const res = await fetch(`http://127.0.0.1:${port}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${HOOK_TOKEN}`,
      },
      body: JSON.stringify({
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/tmp",
        source: "startup",
      }),
    });
    expect(res.status).toBe(204);
    expect(keys.at(-1)).toEqual(["s1"]);
  });

  it("포트를 다른 프로그램이 쓰고 있으면 port-in-use, running은 null", async () => {
    const port = await freePort();
    const blocker = createServer();
    blockers.push(blocker);
    await new Promise<void>((r) => blocker.listen(port, "127.0.0.1", r));
    const result = await start(port);
    expect(result).toEqual({
      state: { kind: "port-in-use", port },
      running: null,
    });
  });
});
