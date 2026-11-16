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
// 500~800ms까지 늘어날 수 있다). 동시 검사 부하가 크면 이 기동 시간 자체가
// 늘어나 "hook이 느려진 것"처럼 보이므로, 매 측정 직전에 아무 일도 안 하는
// Node를 한 번 더 띄워 그 기동 시간(기준선, measureBaselineMs)을 재고
// elapsedMs에서 빼서 비교한다 — 그 결과가 hook 자체가 쓴 시간에 가깝다.
// 기준선 보정 후에도 워치독(1500ms)보다 먼저 끝나야 "정상 종료"로 의미가
// 있다(그렇지 않으면 워치독이 끝낸 걸 정상 종료로 착각할 수 있다).
const MAX_ELAPSED_MS = 1500;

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

interface TimedHookResult extends HookResult {
  /** elapsedMs에서 measureBaselineMs()의 Node 기동 기준선을 뺀 값. */
  deltaMs: number;
}

/**
 * 지금 당장 "아무 일도 안 하는 Node를 띄워서 끝날 때까지" 걸리는 시간을 잰다.
 * hook을 spawn하기 직전에 호출해 같은 순간의 Node 기동 부하를 기준선으로 잡는다.
 */
function measureBaselineMs(): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const child = spawn(process.execPath, ["-e", ""]);
    child.on("error", reject);
    child.on("close", () => {
      resolve(Date.now() - start);
    });
  });
}

/** runHook 직전에 기준선을 재고, elapsedMs를 기준선 보정한 deltaMs를 덧붙인다. */
async function runHookTimed(
  input: Buffer,
  env: Record<string, string | undefined>,
): Promise<TimedHookResult> {
  const baselineMs = await measureBaselineMs();
  const result = await runHook(input, env);
  return { ...result, deltaMs: result.elapsedMs - baselineMs };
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

      const result = await runHookTimed(Buffer.from("{}"), {
        AGENT_OFFICE_HOME: home,
      });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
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

    const result = await runHookTimed(Buffer.from("{}"), {
      AGENT_OFFICE_HOME: home,
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("");
    // 검출력: REQUEST_TIMEOUT_MS(700ms)가 응답 없는 연결을 끊지 못하면 hook이
    // 워치독(1500ms)까지 기다리게 되어 deltaMs가 MAX_ELAPSED_MS를 넘어 실패한다.
    expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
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

      const result = await runHookTimed(trickyInput, {
        AGENT_OFFICE_HOME: home,
      });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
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

      const result = await runHookTimed(Buffer.from("{}"), {
        AGENT_OFFICE_HOME: home,
      });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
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

      const result = await runHookTimed(Buffer.from("{}"), {
        AGENT_OFFICE_HOME: home,
      });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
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
      const result = await runHookTimed(Buffer.from("{}"), {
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
      expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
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

      const result = await runHookTimed(bigInput, { AGENT_OFFICE_HOME: home });

      expect(result.code).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toBe("");
      expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
      expect(requestCount).toBe(0);
    },
  );

  it("표준 입력을 끝내지 않아도 워치독이 끝낸다", { retry: 2 }, async () => {
    const home = makeTempHome();
    writeFileSync(join(home, "token"), "test-token");
    // server.json을 쓰지 않는다 — 어차피 stdin이 안 끝나 main()이 거기까지 못 간다.

    // hook을 띄우기 직전에 기준선을 잰다 — 하한(1400ms)은 워치독(1500ms)의
    // 실제 벽시계 기준이라 기준선과 상관없이 그대로 두고, 상한만 보정한다.
    const baselineMs = await measureBaselineMs();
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
    // 실제로 끝낸 것이지, 다른 경로로 일찍 끝난 게 아님을 보장한다) — 이 값은
    // 벽시계 기준이라 기준선을 빼지 않는다. 검출력: 워치독이 없으면 stdin이
    // 영영 안 끝나 5000ms(기본 테스트 시간 제한)에 걸려 실패하므로 그대로다.
    expect(result.elapsedMs).toBeGreaterThanOrEqual(1400);
    // 상한 = 워치독(1500ms) + 근거 있는 여유(WATCHDOG_UPPER_MARGIN_MS, 아래).
    // 기준선(baselineMs)은 hook을 spawn하기 '직전' 단일 측정이라, 그 뒤 동시
    // 검사 부하가 더 세지면 보정이 실제보다 덜 깎여 보정값이 부풀 수 있다 —
    // 실패 사례(동시 검사 부하 2회차, 3회 재시도 모두): 2082ms·2081ms·2051ms
    // (옛 상한 2000ms 대비 51~82ms 초과). S8(서버가 꺼져 있거나 느려도 Claude
    // Code를 기다리게 하지 않는다)의 핵심은 "워치독이 유한한 시간 안에 끝낸다"는
    // 것이지 그 시간이 정확히 몇 ms인지가 아니다 — 워치독이 없거나 고장 나면
    // stdin이 끝없이 열려 있어 기본 테스트 시간 제한(5000ms)에 걸려 실패하므로,
    // 상한을 WATCHDOG_UPPER_MARGIN_MS로 넉넉히 잡아도 "정상 종료(수 초 안)"와
    // "고장(5000ms 타임아웃)"을 가르는 검출력은 그대로 남는다.
    const WATCHDOG_UPPER_MARGIN_MS = 1300; // 1500 + 1300 = 2800, 관찰된 최대
    // 초과(82ms)보다 한참 넉넉하면서도 5000ms 타임아웃과는 2200ms 틈을 둔다.
    expect(result.elapsedMs - baselineMs).toBeLessThan(
      1500 + WATCHDOG_UPPER_MARGIN_MS,
    );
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

        const result = await runHookTimed(Buffer.from("{}"), {
          AGENT_OFFICE_HOME: home,
        });

        expect(result.code).toBe(0);
        expect(result.stdout).toBe("");
        expect(result.stderr).toBe("");
        expect(result.deltaMs).toBeLessThan(MAX_ELAPSED_MS);
        expect(requestCount).toBe(0);
      },
    );
  });
});
