/**
 * 경로 — 설계 §4.4 "경로"·"처리 순서".
 *
 * `POST /events`는 경비를 모두 통과해야 상태를 바꾸고 중계하며, 그 밖의 어떤 경우에도
 * 본문 없는 `204`만 돌려준다(S3·S8). `GET /ws`는 Origin·Host를 통과하고, 읽기 토큰이
 * 주어졌으면 쿼리 `token`까지 맞아야 업그레이드한다(S2, 3단계 §3.4).
 * 막힌 이유는 화면이 아니라 메모리 카운터로만 센다 — 요청 본문·헤더 값·토큰은 세지 않는다.
 *
 * `staticDir`가 있으면 빌드된 화면을 `GET`·`HEAD`로 내보낸다(3단계 §3.3) — `/events`·`/ws`
 * 뒤에 등록해 두 경로와 겹치지 않는다.
 */

import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { upgradeWebSocket } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebSocket } from "ws";
import {
  parseHookInput,
  type ScreenMessage,
} from "@agent-office/shared";
import type { OfficeState } from "./state.ts";
import type { Hub } from "./ws-hub.ts";
import { isAllowedHost, isAllowedOrigin } from "./guards.ts";
import { tokenMatches } from "./token.ts";
import { readTokenMatches } from "./read-token.ts";
import type { DropCounter, DropReason } from "./drop-counter.ts";

const MAX_EVENT_BODY_BYTES = 1024 * 1024;
const SENT_AT_HEADER = "x-agent-office-sent-at";
const SENT_AT_PATTERN = /^[0-9]+$/;

export function createApp(deps: {
  state: OfficeState;
  getToken: () => string | null;
  serverPort: number;
  webPorts: readonly number[];
  /** 주어지면 `/ws`가 쿼리 `token`을 이 값과 비교한다. 없으면 Origin·Host만. */
  readToken?: string | undefined;
  /** 주어지면 이 폴더의 파일을 `/`에 내보낸다. 없으면 정적 서빙 없음. */
  staticDir?: string | undefined;
  hub: Hub;
  now(): number;
  drops: DropCounter;
}): Hono {
  const { state, getToken, serverPort, webPorts, readToken, staticDir } = deps;
  const { hub, drops } = deps;

  function countDrop(reason: DropReason): Response {
    drops.count(reason);
    return new Response(null, { status: 204 });
  }

  function parseSentAt(header: string | undefined): number | null {
    return header !== undefined && SENT_AT_PATTERN.test(header)
      ? Number(header)
      : null;
  }

  // `;charset=...` 같은 매개변수는 떼고, 대소문자 없이 정확히 "application/json"만
  // 받는다 — `application/jsonx`·`application/json-patch+json`처럼 접두사만 같은
  // 값은 걸러낸다.
  function isJsonContentType(contentType: string | undefined): boolean {
    if (contentType === undefined) {
      return false;
    }
    const mediaType = (contentType.split(";")[0] ?? "").trim().toLowerCase();
    return mediaType === "application/json";
  }

  const app = new Hono();

  app.onError((err, c) => {
    if (c.req.path === "/events") {
      return new Response(null, { status: 204 });
    }
    throw err;
  });

  app.post(
    "/events",
    async (c, next) => {
      if (c.req.header("origin") !== undefined) {
        return countDrop("origin");
      }
      return next();
    },
    async (c, next) => {
      if (!isAllowedHost(c.req.header("host"), serverPort)) {
        return countDrop("host");
      }
      return next();
    },
    async (c, next) => {
      if (!isJsonContentType(c.req.header("content-type"))) {
        return countDrop("content-type");
      }
      return next();
    },
    async (c, next) => {
      // F5: 토큰이 아직 없으면(설치 전) 매 요청 다시 읽어 본다(캐시는 `getToken` 안에서,
      // 값을 찾기 전까지만 한다) — 서버가 hooks:install보다 먼저 떠 있어도 재시작 없이
      // 다음 요청부터 인식한다.
      const token = getToken();
      if (
        token === null ||
        !tokenMatches(token, c.req.header("authorization"))
      ) {
        return countDrop("token");
      }
      return next();
    },
    bodyLimit({
      maxSize: MAX_EVENT_BODY_BYTES,
      onError: () => countDrop("body-limit"),
    }),
    async (c) => {
      let raw: unknown;
      try {
        raw = await c.req.json();
      } catch {
        return countDrop("json");
      }
      const input = parseHookInput(raw);
      if (input === null) {
        return countDrop("schema");
      }
      const messages = state.apply(input, {
        receivedAt: deps.now(),
        sentAt: parseSentAt(c.req.header(SENT_AT_HEADER)),
      });
      hub.broadcast(messages);
      return new Response(null, { status: 204 });
    },
  );

  app.get(
    "/ws",
    async (c, next) => {
      if (
        !isAllowedOrigin(c.req.header("origin"), webPorts) ||
        !isAllowedHost(c.req.header("host"), serverPort)
      ) {
        return c.body(null, 403);
      }
      return next();
    },
    async (c, next) => {
      // Origin·Host를 통과한 뒤에만 토큰을 본다 — 남의 웹사이트가 보낸 요청은 토큰
      // 이유로 세지 않는다. 토큰 값은 어디에도 남기지 않는다(S4).
      if (
        readToken !== undefined &&
        !readTokenMatches(readToken, c.req.query("token") ?? null)
      ) {
        drops.count("ws-token");
        return c.body(null, 403);
      }
      return next();
    },
    upgradeWebSocket(() => ({
      onOpen(_evt, ws) {
        if (ws.raw instanceof WebSocket) {
          hub.add(ws.raw);
        }
        const snapshot: ScreenMessage = {
          type: "snapshot",
          agents: state.snapshot(),
        };
        ws.send(JSON.stringify(snapshot));
      },
      onMessage() {
        // 화면은 보기만 한다 — 화면이 보내는 메시지는 무시한다.
      },
    })),
  );

  if (staticDir !== undefined) {
    // DNS 리바인딩(S2): 화면 파일도 서버 자신의 주소로 온 요청에만 준다.
    app.get(
      "/*",
      async (c, next) => {
        if (!isAllowedHost(c.req.header("host"), serverPort)) {
          return c.body(null, 403);
        }
        c.header("X-Content-Type-Options", "nosniff");
        c.header("Cache-Control", "no-cache");
        c.header("Content-Security-Policy", "frame-ancestors 'none'");
        // `:`가 든 경로는 주지 않는다 — Windows NTFS 대체 스트림(`index.html::$DATA`)·
        // 드라이브 문자 같은 이름이 폴더 안 파일을 다른 이름으로 열지 못하게.
        if (c.req.path.includes(":")) {
          return c.notFound();
        }
        return next();
      },
      // 폴더 밖 파일을 막는 것은 세 단계다(app-static·server-static 테스트):
      // ① `@hono/node-server`가 요청 URL을 만들 때 `.`·`..` 조각을 `new URL`로 접고,
      //    역슬래시가 든 경로는 400으로 끊는다.
      // ② `c.req.path`는 Hono `getPath`가 이미 `decodeURI`한 값이라 `%2e`·`%5c`·`%20`은
      //    풀려 있고 `%2f` 같은 예약 문자만 `%`로 남는다 — `serveStatic`은 `%`가 남은
      //    경로(`allowPercentInPath` 기본 false)와 `.`·`..` 조각·`\`·`//`를 정규식으로 거절.
      // ③ 남은 경로는 `path.join(root, …)`으로 root 아래에만 붙는다(`resolve`가 아님).
      serveStatic({ root: staticDir }),
    );
  }

  return app;
}
