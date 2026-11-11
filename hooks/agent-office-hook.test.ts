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

// 측정은 spawn 시작부터라 Node 기동 시간이 포함된다(평소 70ms, CI·부하 시
// 500~800ms까지 늘어날 수 있다) — hook 자체가 아니라 "자식 프로세스를 띄워서
// 끝날 때까지"를 재는 것이므로 워치독(1500ms)보다 넉넉하게 잡는다.
const MAX_ELAPSED_MS = 2000;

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

  it(
    "닫힌 포트면 요청 실패를 무시하고 조용히 금방 끝난다",
    { retry: 2 },
    async () => {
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
      expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
    },
  );

  it("연결만 받고 응답 안 하는 서버면 금방 끝난다", { retry: 2 }, async () => {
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
    expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
  });

  it(
    "정상 서버면 받은 표준 입력을 바이트 그대로 POST /events로 보낸다",
    { retry: 2 },
    async () => {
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
      expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
      expect(received.method).toBe("POST");
      expect(received.url).toBe("/events");
      expect(received.authorization).toBe(`Bearer ${token}`);
      expect(received.sentAt).toMatch(/^[0-9]+$/);
      expect(received.contentType).toBe("application/json");
      expect(received.body.equals(trickyInput)).toBe(true);
    },
  );

  it(
    "토큰 파일이 없으면 요청을 보내지 않고 조용히 끝난다",
    { retry: 2 },
    async () => {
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
      expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
      expect(requestCount).toBe(0);
    },
  );

  it(
    "307 리다이렉트를 따라가지 않는다 — 리다이렉트 대상엔 요청이 안 간다",
    { retry: 2 },
    async () => {
      const home = makeTempHome();
      writeFileSync(join(home, "token"), "test-token");

      let targetRequestCount = 0;
      const target = http.createServer((_req, res) => {
        targetRequestCount += 1;
        res.writeHead(204);
        res.end();
      });
      servers.push(target);
      const targetPort = await new Promise<number>((resolve) => {
        target.listen(0, "127.0.0.1", () => {
          resolve(addressPort(target.address()));
        });
      });

      const primary = http.createServer((_req, res) => {
        res.writeHead(307, {
          location: `http://127.0.0.1:${targetPort}/x`,
        });
        res.end();
      });
      servers.push(primary);
      const primaryPort = await new Promise<number>((resolve) => {
        primary.listen(0, "127.0.0.1", () => {
          resolve(addressPort(primary.address()));
        });
      });
      writeFileSync(
        join(home, "server.json"),
        JSON.stringify({ port: primaryPort }),
      );

      const result = await runHook(Buffer.from("{}"), {
        AGENT_OFFICE_HOME: home,
      });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
      expect(targetRequestCount).toBe(0);
    },
  );

  it(
    "HTTP_PROXY·NODE_USE_ENV_PROXY를 타지 않고 127.0.0.1로 직접 간다",
    { retry: 2 },
    async () => {
      const home = makeTempHome();
      writeFileSync(join(home, "token"), "test-token");

      let targetRequestCount = 0;
      const target = http.createServer((_req, res) => {
        targetRequestCount += 1;
        res.writeHead(204);
        res.end();
      });
      servers.push(target);
      const targetPort = await new Promise<number>((resolve) => {
        target.listen(0, "127.0.0.1", () => {
          resolve(addressPort(target.address()));
        });
      });

      let proxyRequestCount = 0;
      let proxyConnectCount = 0;
      const proxy = http.createServer((_req, res) => {
        proxyRequestCount += 1;
        res.writeHead(502);
        res.end();
      });
      proxy.on("connect", (_req, socket) => {
        proxyConnectCount += 1;
        socket.end();
      });
      servers.push(proxy);
      const proxyPort = await new Promise<number>((resolve) => {
        proxy.listen(0, "127.0.0.1", () => {
          resolve(addressPort(proxy.address()));
        });
      });

      writeFileSync(
        join(home, "server.json"),
        JSON.stringify({ port: targetPort }),
      );

      const proxyUrl = `http://127.0.0.1:${proxyPort}`;
      const result = await runHook(Buffer.from("{}"), {
        AGENT_OFFICE_HOME: home,
        NODE_USE_ENV_PROXY: "1",
        HTTP_PROXY: proxyUrl,
        http_proxy: proxyUrl,
        // 바깥 환경에 NO_PROXY=127.0.0.1 같은 값이 있으면 agent:false를 지워도
        // 이 테스트가 통과해버려 의미가 없어진다 — 명시적으로 비운다.
        NO_PROXY: "",
        no_proxy: "",
      });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
      expect(proxyRequestCount).toBe(0);
      expect(proxyConnectCount).toBe(0);
      expect(targetRequestCount).toBe(1);
    },
  );

  it(
    "표준 입력이 1MiB를 넘으면 요청을 보내지 않고 끝난다",
    { retry: 2 },
    async () => {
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
      expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
      expect(requestCount).toBe(0);
    },
  );

  it("표준 입력을 끝내지 않아도 워치독이 끝낸다", { retry: 2 }, async () => {
    const home = makeTempHome();
    writeFileSync(join(home, "token"), "test-token");
    // server.json을 쓰지 않는다 — 어차피 stdin이 안 끝나 main()이 거기까지 못 간다.

    const start = Date.now();
    const child = spawn(process.execPath, [HOOK_PATH], {
      env: { ...process.env, AGENT_OFFICE_HOME: home },
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    // 표준 입력을 절대 end()하지 않는다 — 워치독만이 끝낼 수 있어야 한다.

    const result = await new Promise<HookResult>((resolve) => {
      child.on("close", (code) => {
        resolve({
          code,
          stdout: Buffer.concat(stdoutChunks).toString("utf8"),
          stderr: Buffer.concat(stderrChunks).toString("utf8"),
          elapsedMs: Date.now() - start,
        });
      });
    });
    child.stdin.destroy();

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    // 워치독은 1500ms에 걸리므로 그보다 일찍 끝나면 안 된다(이 값이 워치독이
    // 실제로 끝낸 것이지, 다른 경로로 일찍 끝난 게 아님을 보장한다). 상한은
    // spawn 기준(Node 기동 포함)이라 MAX_ELAPSED_MS보다 더 여유 있게 잡는다 —
    // 워치독이 없으면 stdin이 영영 안 끝나 5000ms(기본 테스트 시간 제한)에
    // 걸려 실패하므로 검출력은 그대로다.
    expect(result.elapsedMs).toBeGreaterThanOrEqual(1400);
    expect(result.elapsedMs).toBeLessThan(2500);
  });

  describe("이상한 설정이면 요청 없이 조용히 끝난다", () => {
    const cases: Array<{
      name: string;
      setup: (home: string, realPort: number) => void;
    }> = [
      {
        name: "server.json이 없음",
        setup: (home) => {
          writeFileSync(join(home, "token"), "test-token");
        },
      },
      {
        name: 'port가 문자열("4280")',
        setup: (home) => {
          writeFileSync(join(home, "token"), "test-token");
          writeFileSync(
            join(home, "server.json"),
            JSON.stringify({ port: "4280" }),
          );
        },
      },
      {
        name: "port가 0",
        setup: (home) => {
          writeFileSync(join(home, "token"), "test-token");
          writeFileSync(join(home, "server.json"), JSON.stringify({ port: 0 }));
        },
      },
      {
        name: "port가 65536",
        setup: (home) => {
          writeFileSync(join(home, "token"), "test-token");
          writeFileSync(
            join(home, "server.json"),
            JSON.stringify({ port: 65536 }),
          );
        },
      },
      {
        name: "port가 소수(4280.5)",
        setup: (home) => {
          writeFileSync(join(home, "token"), "test-token");
          writeFileSync(
            join(home, "server.json"),
            JSON.stringify({ port: 4280.5 }),
          );
        },
      },
      {
        name: "토큰 파일이 공백만",
        setup: (home, realPort) => {
          writeFileSync(join(home, "token"), "   \n");
          writeFileSync(
            join(home, "server.json"),
            JSON.stringify({ port: realPort }),
          );
        },
      },
    ];

    it.each(cases)(
      "$name → 요청 0·종료 0·출력 없음",
      { retry: 2 },
      async ({ setup }) => {
        const home = makeTempHome();

        let requestCount = 0;
        const server = http.createServer((_req, res) => {
          requestCount += 1;
          res.writeHead(204);
          res.end();
        });
        servers.push(server);
        const realPort = await new Promise<number>((resolve) => {
          server.listen(0, "127.0.0.1", () => {
            resolve(addressPort(server.address()));
          });
        });

        setup(home, realPort);

        const result = await runHook(Buffer.from("{}"), {
          AGENT_OFFICE_HOME: home,
        });

        expect(result.code).toBe(0);
        expect(result.stdout).toBe("");
        expect(result.stderr).toBe("");
        expect(result.elapsedMs).toBeLessThan(MAX_ELAPSED_MS);
        expect(requestCount).toBe(0);
      },
    );
  });
});
