import { afterEach, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import * as http from "node:http";
import * as net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK_PATH = fileURLToPath(
  new URL("./agent-office-hook.mjs", import.meta.url),
);

interface HookResult {
  code: number | null;
  stdout: string;
  stderr: string;
  elapsedMs: number;
}

function runHook(
  input: Buffer,
  env: Record<string, string | undefined>,
): Promise<HookResult> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const child = spawn(process.execPath, [HOOK_PATH], {
      env: { ...process.env, ...env },
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    // 자식이 (1MiB 초과 등으로) 표준 입력을 먼저 닫을 수 있다 — 그 뒤에 쓰기가
    // 실패해도(EPIPE/EOF) 테스트가 죽지 않게 삼킨다.
    child.stdin.on("error", () => {});
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        code,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        elapsedMs: Date.now() - start,
      });
    });
    child.stdin.end(input);
  });
}

function addressPort(address: net.AddressInfo | string | null): number {
  if (address === null || typeof address === "string") {
    throw new Error("expected an AddressInfo");
  }
  return address.port;
}

describe("agent-office-hook.mjs", () => {
  const dirs: string[] = [];
  const servers: Array<{ close: (cb: () => void) => void }> = [];

  function makeTempHome(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-hook-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    for (const server of servers.splice(0)) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("닫힌 포트면 요청 실패를 무시하고 1500ms 안에 조용히 끝난다", async () => {
    const home = makeTempHome();
    writeFileSync(join(home, "token"), "test-token");

    const probe = net.createServer();
    const port = await new Promise<number>((resolve) => {
      probe.listen(0, "127.0.0.1", () => {
        resolve(addressPort(probe.address()));
      });
    });
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    writeFileSync(join(home, "server.json"), JSON.stringify({ port }));

    const result = await runHook(Buffer.from("{}"), {
      AGENT_OFFICE_HOME: home,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    expect(result.elapsedMs).toBeLessThan(1500);
  });

  it("연결만 받고 응답 안 하는 서버면 1500ms 안에 끝난다", async () => {
    const home = makeTempHome();
    writeFileSync(join(home, "token"), "test-token");

    const server = net.createServer((socket) => {
      // 연결만 받고 아무 응답도 보내지 않는다. flowing 모드로 바꿔 둬야
      // (Windows IOCP가 recv()를 걸어야) 상대가 끊었을 때 곧바로 감지한다.
      socket.resume();
    });
    servers.push(server);
    const port = await new Promise<number>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve(addressPort(server.address()));
      });
    });
    writeFileSync(join(home, "server.json"), JSON.stringify({ port }));

    const result = await runHook(Buffer.from("{}"), {
      AGENT_OFFICE_HOME: home,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    expect(result.elapsedMs).toBeLessThan(1500);
  });

  it("정상 서버면 받은 표준 입력을 바이트 그대로 POST /events로 보낸다", async () => {
    const home = makeTempHome();
    const token = "test-token-xyz";
    writeFileSync(join(home, "token"), token);

    const received: {
      method: string | undefined;
      url: string | undefined;
      authorization: string | undefined;
      sentAt: string | undefined;
      contentType: string | undefined;
      body: Buffer;
    } = {
      method: undefined,
      url: undefined,
      authorization: undefined,
      sentAt: undefined,
      contentType: undefined,
      body: Buffer.alloc(0),
    };

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        received.method = req.method;
        received.url = req.url;
        received.authorization = req.headers.authorization;
        received.sentAt = req.headers["x-agent-office-sent-at"] as
          string | undefined;
        received.contentType = req.headers["content-type"];
        received.body = Buffer.concat(chunks);
        res.writeHead(204);
        res.end();
      });
    });
    servers.push(server);
    const port = await new Promise<number>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve(addressPort(server.address()));
      });
    });
    writeFileSync(join(home, "server.json"), JSON.stringify({ port }));

    // 셸 특수문자 + 한글 + 이모지가 바이트 그대로 도착하는지 본다.
    const trickyInput = Buffer.from(
      '{"cmd":"`$(whoami)`; & | > \\"\'","텍스트":"한글 내용 🎉"}',
      "utf8",
    );

    const result = await runHook(trickyInput, { AGENT_OFFICE_HOME: home });

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    expect(result.elapsedMs).toBeLessThan(1500);
    expect(received.method).toBe("POST");
    expect(received.url).toBe("/events");
    expect(received.authorization).toBe(`Bearer ${token}`);
    expect(received.sentAt).toMatch(/^[0-9]+$/);
    expect(received.contentType).toBe("application/json");
    expect(received.body.equals(trickyInput)).toBe(true);
  });

  it("토큰 파일이 없으면 요청을 보내지 않고 조용히 끝난다", async () => {
    const home = makeTempHome();
    // token 파일을 쓰지 않는다.

    let requestCount = 0;
    const server = http.createServer((_req, res) => {
      requestCount += 1;
      res.writeHead(204);
      res.end();
    });
    servers.push(server);
    const port = await new Promise<number>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve(addressPort(server.address()));
      });
    });
    writeFileSync(join(home, "server.json"), JSON.stringify({ port }));

    const result = await runHook(Buffer.from("{}"), {
      AGENT_OFFICE_HOME: home,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    expect(result.elapsedMs).toBeLessThan(1500);
    expect(requestCount).toBe(0);
  });

  it("표준 입력이 1MiB를 넘으면 요청을 보내지 않고 끝난다", async () => {
    const home = makeTempHome();
    writeFileSync(join(home, "token"), "test-token");

    let requestCount = 0;
    const server = http.createServer((_req, res) => {
      requestCount += 1;
      res.writeHead(204);
      res.end();
    });
    servers.push(server);
    const port = await new Promise<number>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve(addressPort(server.address()));
      });
    });
    writeFileSync(join(home, "server.json"), JSON.stringify({ port }));

    const bigInput = Buffer.alloc(2 * 1024 * 1024, 65); // 2MiB, 'A'로 채움

    const result = await runHook(bigInput, { AGENT_OFFICE_HOME: home });

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    expect(result.elapsedMs).toBeLessThan(1500);
    expect(requestCount).toBe(0);
  });
});
