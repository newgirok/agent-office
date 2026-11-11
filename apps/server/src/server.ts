import { createAdaptorServer } from "@hono/node-server";
import type { WebSocketServerLike } from "@hono/node-server";
import type { Server as NodeHttpServer } from "node:http";
import type { Hono } from "hono";
import { WebSocketServer } from "ws";
import { DEFAULT_PORTS, HOST } from "@agent-office/shared";
import { createApp } from "./app.ts";
import { createOfficeState } from "./state.ts";
import { createBranchReader } from "./git-branch.ts";
import { createHub } from "./ws-hub.ts";

const SWEEP_INTERVAL_MS = 60_000;
const WS_MAX_PAYLOAD_BYTES = 1024;

export interface RunningServer {
  readonly host: string;
  readonly port: number;
  close(): Promise<void>;
}

export interface StartOptions {
  token?: string | null;
  webPort?: number;
}

export function startServer(
  port: number,
  options?: StartOptions,
): Promise<RunningServer> {
  return new Promise((resolve, reject) => {
    const token = options?.token ?? null;
    const webPort = options?.webPort ?? DEFAULT_PORTS.web;

    const state = createOfficeState({ branchOf: createBranchReader() });
    const hub = createHub();
    const wss = new WebSocketServer({
      noServer: true,
      maxPayload: WS_MAX_PAYLOAD_BYTES,
    });

    // 0단계부터 그대로: 포트 0(임의 배정)일 때 실제 포트는 listen 뒤에야 안다. 하지만
    // Host 검사(`createApp`의 `serverPort`)는 그 실제 포트가 있어야 하므로, 서버를 먼저
    // 만들어 listen한 뒤 그 포트로 app을 만들어 끼운다 — 연결은 listen 콜백 전에는 생기지
    // 않으므로 안전하다.
    let app: Hono | null = null;

    // `ws`의 `ServerOptions.noServer`는 타입에 `| undefined`를 명시해 적어서(DefinitelyTyped
    // 관례), `exactOptionalPropertyTypes` 아래에서 `@hono/node-server`의 `WebSocketServerLike`
    // (`noServer?: boolean`)와 구조적으로 안 맞는다 — 실제 동작과는 무관한 타입 선언 간
    // 충돌이라 여기서만 단언한다. 서버도 http(HTTPS·HTTP2 옵션을 안 줌)로 고정이라 단언한다.
    const server = createAdaptorServer({
      fetch: (request, env) => {
        if (app === null) {
          return new Response(null, { status: 503 });
        }
        return app.fetch(request, env);
      },
      hostname: HOST,
      websocket: { server: wss as unknown as WebSocketServerLike },
    }) as NodeHttpServer;

    const onStartError = (err: Error): void => {
      reject(err);
    };
    server.on("error", onStartError);

    server.listen(port, HOST, () => {
      server.off("error", onStartError);
      server.on("error", (err: Error) => {
        // 가리기 전 글이 들어갈 수 없는 시스템 오류(소켓 오류 등)만 한 줄 남긴다.
        console.error("agent-office 서버 오류:", err.message);
      });

      const info = server.address();
      if (info === null || typeof info === "string") {
        reject(new Error("server address unavailable"));
        return;
      }
      const actualPort = info.port;

      app = createApp({
        state,
        token,
        serverPort: actualPort,
        webPort,
        hub,
        now: Date.now,
      });

      const sweepTimer = setInterval(() => {
        hub.broadcast(state.sweep(Date.now()));
      }, SWEEP_INTERVAL_MS);
      sweepTimer.unref();

      resolve({
        host: info.address,
        port: actualPort,
        close: () =>
          new Promise((closeResolve) => {
            clearInterval(sweepTimer);
            hub.closeAll();
            server.closeAllConnections();
            server.close(() => closeResolve());
          }),
      });
    });
  });
}
