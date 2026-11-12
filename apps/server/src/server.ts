import { createAdaptorServer } from "@hono/node-server";
import type { WebSocketServerLike } from "@hono/node-server";
import { Server as NodeHttpServer } from "node:http";
import type { Hono } from "hono";
import { WebSocketServer } from "ws";
import { DEFAULT_PORTS, HOST } from "@agent-office/shared";
import { createApp } from "./app.ts";
import { createOfficeState } from "./state.ts";
import { createBranchReader } from "./git-branch.ts";
import { createHub } from "./ws-hub.ts";
import { createDropCounter, formatDropLine } from "./drop-counter.ts";

const SWEEP_INTERVAL_MS = 60_000;
const WS_MAX_PAYLOAD_BYTES = 1024;

export interface RunningServer {
  readonly host: string;
  readonly port: number;
  close(): Promise<void>;
}

export interface StartOptions {
  getToken?: () => string | null;
  webPort?: number;
}

export function startServer(
  port: number,
  options?: StartOptions,
): Promise<RunningServer> {
  return new Promise((resolve, reject) => {
    // 빈 문자열 토큰은 "토큰 없음"과 같게 둔다 — 모든 이벤트를 버린다.
    const rawGetToken = options?.getToken ?? (() => null);
    const getToken = (): string | null => rawGetToken() || null;
    const webPort = options?.webPort ?? DEFAULT_PORTS.web;

    const state = createOfficeState({ branchOf: createBranchReader() });
    const hub = createHub();
    const drops = createDropCounter();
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
    // 충돌이라 여기서만 단언한다.
    const rawServer = createAdaptorServer({
      fetch: (request, env) => {
        if (app === null) {
          return new Response(null, { status: 503 });
        }
        return app.fetch(request, env);
      },
      hostname: HOST,
      websocket: { server: wss as unknown as WebSocketServerLike },
      // Node는 기본으로 "'upgrade' 리스너가 하나라도 있으면" 업그레이드를 받아들인다
      // (`shouldUpgradeCallback` 기본값). `@hono/node-server`가 그 리스너 하나를 이미
      // 달아 두는데(websocket 옵션을 줬으므로), 그 리스너는 `Upgrade` 값이 "websocket"이
      // 아니면 조용히 `return`만 해서 — 소켓이 응답도 못 받고 닫히지도 않은 채 영원히
      // 남는다(Node가 'upgrade' 쪽으로 넘겨준 요청은 'request' 이벤트로 다시 안 간다).
      // `shouldUpgradeCallback`으로 "websocket일 때만 업그레이드로 본다"를 직접 정해서,
      // 그 밖의 Upgrade 요청은 보통 HTTP 요청('request' 이벤트)으로 흘러 우리 라우팅(결국
      // 404)을 그대로 타고 끝나게 한다. `upgrade` 리스너를 하나 더 다는 방식은 쓰지
      // 않는다 — node-server는 리스너가 정확히 1개일 때만 403·404를 직접 써 준다.
      serverOptions: {
        shouldUpgradeCallback: (request) =>
          request.headers.upgrade?.toLowerCase() === "websocket",
      },
    });

    // `createAdaptorServer`는 HTTPS·HTTP2 옵션을 전혀 안 줬을 때도 타입이
    // `Server | Http2Server | Http2SecureServer` 합집합이다. 항상 `node:http`의
    // `Server`라는 걸 단언이 아니라 실제로 확인한다.
    if (!(rawServer instanceof NodeHttpServer)) {
      reject(new Error("expected a plain http.Server"));
      return;
    }
    const server = rawServer;

    // 망가진 `Host`(예: `127.0.0.1.:4280`·`a b`)는 `@hono/node-server`의 요청 변환
    // (`newRequest`)이 우리 `fetch`(그래서 `createApp`의 Host 검사)보다 먼저 던져
    // 본문 없는 `400`으로 끝난다(`handleRequestError` — 헤더도 CORS 없이 그대로).
    // `createAdaptorServer`의 `Options`는 그 변환 단계의 `errorHandler`를 받지 않아
    // (내부 `getRequestListener`에만 있고 전달되지 않음) 여기서 204로 바꿔 줄 수 없다
    // — hook은 이런 Host를 보내지 않으므로 예외로 남겨 둔다.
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
        getToken,
        serverPort: actualPort,
        webPort,
        hub,
        now: Date.now,
        drops,
      });

      const sweepTimer = setInterval(() => {
        hub.broadcast(state.sweep(Date.now()));
        const dropLine = formatDropLine(drops.take());
        if (dropLine !== null) {
          console.log(dropLine);
        }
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
