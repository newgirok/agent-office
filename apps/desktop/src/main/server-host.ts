/**
 * 앱 안에서 서버 띄우기 — 3단계 설계 §3.3·§3.4.
 *
 * 빌드된 화면(`staticDir`)을 같은 포트에서 내보내고, 화면 Origin은 서버 자신(`webPorts:
 * [port]`)이며, `/ws`는 실행마다 만든 읽기 토큰을 요구한다. hook 토큰은 지금처럼 hook 홈
 * 폴더의 `token` 파일에서 읽는다(서버의 `createTokenProvider` 그대로).
 */

import {
  startServer,
  type RunningServer,
} from "@agent-office/server";
import { createTokenProvider } from "@agent-office/server/token";

export type ServerHostState =
  | { kind: "running"; port: number }
  | { kind: "port-in-use"; port: number }
  | { kind: "failed"; message: string };

/** 툴팁·메뉴에 그대로 보여도 되는 고정 문구 — 에러 원문(경로 등)은 넣지 않는다. */
const FAILED_MESSAGE = "서버를 시작하지 못했어요";

function errorCode(error: unknown): unknown {
  return typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;
}

export function classifyStartError(
  error: unknown,
  port: number,
): ServerHostState {
  if (errorCode(error) === "EADDRINUSE") {
    return { kind: "port-in-use", port };
  }
  return { kind: "failed", message: FAILED_MESSAGE };
}

export async function startEmbeddedServer(options: {
  port: number;
  staticDir: string;
  readToken: string;
  tokenHome: string;
}): Promise<{ state: ServerHostState; running: RunningServer | null }> {
  try {
    const running = await startServer(options.port, {
      getToken: createTokenProvider(options.tokenHome),
      readToken: options.readToken,
      webPorts: [options.port],
      staticDir: options.staticDir,
    });
    return { state: { kind: "running", port: running.port }, running };
  } catch (error) {
    return { state: classifyStartError(error, options.port), running: null };
  }
}
