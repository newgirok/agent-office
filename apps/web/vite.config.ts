import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { HOST, readPorts } from "@agent-office/shared";

const ports = readPorts(process.env);

/**
 * 프록시가 서버로 보낼 /ws 경로 — 3단계 설계 §3.4.
 *
 * 서버 `readTokenMatches`는 쿼리의 **첫 번째** `token`만 본다. 그래서 이미 있는 token은
 * 지우고 읽기 토큰 하나만 넣는다(덧붙이지 않음) — `/ws?token=evil` → `/ws?token=<토큰>`.
 * 토큰이 없으면(설치 안 됨 등) 경로를 그대로 둔다.
 */
function rewriteWsProxyPath(
  path: string,
  readToken: string | undefined,
): string {
  if (readToken === undefined || readToken === "") {
    return path;
  }
  const url = new URL(path, "http://localhost");
  url.searchParams.delete("token");
  url.searchParams.set("token", readToken);
  return `${url.pathname}${url.search}`;
}

/**
 * 프록시 대상 경로 — 정확히 `/ws`·`/ws?…`만(`^`로 시작하면 Vite가 정규식으로 본다).
 * 접두사 매칭("/ws"로만 두면)은 `/ws/../events`처럼 rewrite의 `new URL`이 `..`를 정리해
 * 다른 경로로 가는 요청까지 받아 버린다 — 보안 리뷰 반영.
 */
export const WS_PROXY_CONTEXT = "^/ws(\\?.*)?$";

/**
 * 3D 에셋(`src/assets/office-3d/`)은 크기와 상관없이 늘 파일로 — 작은 GLB·PNG가 `data:`
 * URL로 JS에 박히면 GLTFLoader가 `fetch`하는데 앱 CSP의 `connect-src`가 `data:`를 막는다.
 * 그 밖은 `undefined`(Vite 기본 4 KiB 규칙).
 */
function assetsInlineLimit(filePath: string): false | undefined {
  return filePath.replaceAll("\\", "/").includes("/assets/office-3d/")
    ? false
    : undefined;
}

export default defineConfig({
  plugins: [react()],
  build: { assetsInlineLimit },
  server: {
    host: HOST,
    port: ports.web,
    strictPort: true,
    proxy: {
      [WS_PROXY_CONTEXT]: {
        target: `ws://127.0.0.1:${ports.server}`,
        ws: true,
        // 서버는 Host 헤더가 자기 자신(127.0.0.1:<서버 포트>)인지 본다 — changeOrigin이
        // Host만 바꾼다(Origin 헤더는 그대로 두므로 웹 포트가 유지된다).
        changeOrigin: true,
        // 업그레이드(WS)가 아닌 보통 HTTP 요청은 res가 있다 — 그런 요청은 프록시하지
        // 않는다(404). 안 그러면 ws 타깃에 HTTP를 보내다 에러 로그에 rewrite된
        // 경로(토큰 포함)를 그대로 찍는다 — 보안 리뷰 반영.
        bypass: (_req, res) => (res === undefined ? undefined : false),
        rewrite: (path) =>
          rewriteWsProxyPath(path, process.env.AGENT_OFFICE_READ_TOKEN),
      },
    },
  },
  preview: { host: HOST, port: ports.web, strictPort: true },
});
