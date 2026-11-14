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

export default defineConfig({
  plugins: [react()],
  server: {
    host: HOST,
    port: ports.web,
    strictPort: true,
    proxy: {
      "/ws": {
        target: `ws://127.0.0.1:${ports.server}`,
        ws: true,
        // 서버는 Host 헤더가 자기 자신(127.0.0.1:<서버 포트>)인지 본다 — changeOrigin이
        // Host만 바꾼다(Origin 헤더는 그대로 두므로 웹 포트가 유지된다).
        changeOrigin: true,
        rewrite: (path) =>
          rewriteWsProxyPath(path, process.env.AGENT_OFFICE_READ_TOKEN),
      },
    },
  },
  preview: { host: HOST, port: ports.web, strictPort: true },
});
