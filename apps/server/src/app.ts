/**
 * 경로 — 설계 §4.4 "경로"·"처리 순서".
 *
 * `POST /events`는 경비를 모두 통과해야 상태를 바꾸고 중계하며, 그 밖의 어떤 경우에도
 * 본문 없는 `204`만 돌려준다(S3·S8). `GET /ws`는 Origin·Host를 통과해야 업그레이드한다(S2).
 * 막힌 이유는 화면이 아니라 메모리 카운터로만 센다 — 요청 본문·헤더 값은 세지 않는다.
 */

import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { upgradeWebSocket } from "@hono/node-server";
import { WebSocket } from "ws";
import {
  parseHookInput,
  type ScreenMessage,
} from "@agent-office/shared";
import type { OfficeState } from "./state.ts";
import type { Hub } from "./ws-hub.ts";
import { isAllowedHost, isAllowedOrigin } from "./guards.ts";
import { tokenMatches } from "./token.ts";

const MAX_EVENT_BODY_BYTES = 64 * 1024;
const SENT_AT_HEADER = "x-agent-office-sent-at";
const SENT_AT_PATTERN = /^[0-9]+$/;

export function createApp(deps: {
  state: OfficeState;
  getToken: () => string | null;
  serverPort: number;
  webPort: number;
  hub: Hub;
  now(): number;
}): Hono {
  const { state, getToken, serverPort, webPort, hub } = deps;

  // 버린 이유는 여기(메모리)에만 센다 — 요청 내용은 담지 않는다.
  const dropped: Record<string, number> = {};
  function countDrop(reason: string): Response {
    dropped[reason] = (dropped[reason] ?? 0) + 1;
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
        !isAllowedOrigin(c.req.header("origin"), webPort) ||
        !isAllowedHost(c.req.header("host"), serverPort)
      ) {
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

  return app;
}
