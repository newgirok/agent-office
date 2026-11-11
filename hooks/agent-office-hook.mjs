// 설계 §4.1 "hook 스크립트" — Claude Code 세션 안에서 async hook으로 백그라운드 실행된다.
// 의존성 없음, 빌드 없음. stdout·stderr에 아무것도 쓰지 않고, 항상 exit(0)으로 끝나며,
// 1.5초 안에 반드시 끝난다(S8). 표준 입력을 해석·실행하지 않고 바이트 그대로 서버로 넘긴다.
//
// fetch가 아니라 node:http의 http.request를 쓴다: fetch는 기본적으로 3xx를 따라가고
// (redirect: "follow"), NODE_USE_ENV_PROXY=1 + HTTP_PROXY가 있으면 127.0.0.1 요청도
// 프록시로 보낸다 — 둘 다 원문이 127.0.0.1 밖으로 나갈 길이 된다(S1·S7). http.request는
// 리다이렉트를 따라가지 않고, agent: false로 쓰면 어떤 프록시 설정도 타지 않는다.

import { readFileSync } from "node:fs";
import * as http from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";

const HOME_DIR_NAME = ".agent-office";
const MAX_BODY_BYTES = 1024 * 1024; // 1MiB
// 로컬 서버는 수 ms 안에 응답한다 — 시간 초과 경로가 워치독(1500ms)보다
// 넉넉히(~800ms) 먼저 끝나도록 짧게 잡는다.
const REQUEST_TIMEOUT_MS = 700;
const WATCHDOG_MS = 1500;

// 무슨 일이 있어도 1.5초 안에 끝난다.
setTimeout(() => {
  process.exit(0);
}, WATCHDOG_MS).unref();

// 예상치 못한 오류도 조용히 끝낸다 — stdout·stderr에 아무것도 남기지 않는다.
process.on("uncaughtException", () => {
  process.exit(0);
});
process.on("unhandledRejection", () => {
  process.exit(0);
});

function resolveHome() {
  return process.env.AGENT_OFFICE_HOME || join(homedir(), HOME_DIR_NAME);
}

/** `<home>/token`을 읽는다. 없거나 비어 있으면 `null`(앞뒤 공백 제거). */
function readToken(home) {
  try {
    const content = readFileSync(join(home, "token"), "utf8").trim();
    return content.length > 0 ? content : null;
  } catch {
    return null;
  }
}

/** `<home>/server.json`에서 `port`를 읽는다. 1~65535 정수가 아니면 `null`. */
function readPort(home) {
  try {
    const content = readFileSync(join(home, "server.json"), "utf8");
    const parsed = JSON.parse(content);
    const port = parsed.port;
    return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
  } catch {
    return null;
  }
}

/**
 * 표준 입력을 Buffer로 모은다. 1MiB를 넘으면 더 읽지 않고 `{ ok: false }`를 돌려준다
 * (문자열로 디코드·재인코딩하지 않음 — 바이트 그대로 유지).
 */
function readStdin(maxBytes) {
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    function finish(result) {
      if (settled) {
        return;
      }
      settled = true;
      process.stdin.removeAllListeners();
      resolve(result);
    }

    process.stdin.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        finish({ ok: false });
        return;
      }
      chunks.push(chunk);
    });
    process.stdin.on("end", () => {
      finish({ ok: true, body: Buffer.concat(chunks) });
    });
    process.stdin.on("error", () => {
      finish({ ok: false });
    });
  });
}

/**
 * `127.0.0.1:<port>/events`로 POST 한 번. 리다이렉트를 따라가지 않고(`http.request`
 * 자체가 안 함), `agent: false`로 어떤 프록시 환경변수도 타지 않는다. 응답 본문은
 * 읽지 않고 버린다(`res.resume()`) — 끝내지 않는 서버에도 금방 끝난다. 오류·시간
 * 초과는 모두 조용히 삼킨다.
 */
function sendEvent(port, token, body) {
  return new Promise((resolve) => {
    let settled = false;
    function finish() {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    }

    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/events",
        method: "POST",
        agent: false,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "x-agent-office-sent-at": String(Date.now()),
          "content-length": body.length,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
      (res) => {
        res.resume();
        finish();
      },
    );
    req.on("error", () => {
      finish();
    });
    req.end(body);
  });
}

async function main() {
  const stdinResult = await readStdin(MAX_BODY_BYTES);
  if (!stdinResult.ok) {
    return;
  }

  const home = resolveHome();

  const token = readToken(home);
  if (token === null) {
    return;
  }

  const port = readPort(home);
  if (port === null) {
    return;
  }

  await sendEvent(port, token, stdinResult.body);
}

main()
  .catch(() => {})
  .finally(() => {
    process.exit(0);
  });
