// 설계 §4.1 "hook 스크립트" — Claude Code 세션 안에서 async hook으로 백그라운드 실행된다.
// 의존성 없음, 빌드 없음. stdout·stderr에 아무것도 쓰지 않고, 항상 exit(0)으로 끝나며,
// 1.5초 안에 반드시 끝난다(S8). 표준 입력을 해석·실행하지 않고 바이트 그대로 서버로 넘긴다.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const HOME_DIR_NAME = ".agent-office";
const MAX_BODY_BYTES = 1024 * 1024; // 1MiB
const FETCH_TIMEOUT_MS = 1000;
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

  await fetch(`http://127.0.0.1:${port}/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      "x-agent-office-sent-at": String(Date.now()),
    },
    body: stdinResult.body,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
}

main()
  .catch(() => {})
  .finally(() => {
    process.exit(0);
  });
