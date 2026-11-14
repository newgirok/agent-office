import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ProxyOptions } from "vite";

/** `server.proxy["/ws"]`는 문자열일 수도 있는 타입이라, 객체 쪽만 꺼낸다. */
function wsProxyOptions(
  proxy: string | ProxyOptions | undefined,
): ProxyOptions {
  if (proxy === undefined || typeof proxy === "string") {
    throw new Error("/ws 프록시 설정이 객체가 아닙니다");
  }
  return proxy;
}

beforeEach(() => {
  vi.stubEnv("AGENT_OFFICE_WEB_PORT", "");
  vi.stubEnv("AGENT_OFFICE_SERVER_PORT", "");
  vi.stubEnv("AGENT_OFFICE_READ_TOKEN", "");
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it("dev and preview servers listen on 127.0.0.1:4281 without falling back to another port", async () => {
  const { default: config } = await import("./vite.config.ts");
  for (const server of [config.server, config.preview]) {
    expect(server).toMatchObject({
      host: "127.0.0.1",
      port: 4281,
      strictPort: true,
    });
  }
});

it("개발 서버가 /ws를 서버 포트로 ws 프록시한다", async () => {
  const { default: config } = await import("./vite.config.ts");
  const proxy = wsProxyOptions(config.server?.proxy?.["/ws"]);
  expect(proxy).toMatchObject({
    target: "ws://127.0.0.1:4280",
    ws: true,
    changeOrigin: true,
  });
});

it("AGENT_OFFICE_READ_TOKEN이 있으면 프록시 경로의 기존 token을 지우고 그 값 하나만 붙인다(덧붙이지 않음)", async () => {
  vi.stubEnv("AGENT_OFFICE_READ_TOKEN", "a".repeat(64));
  const { default: config } = await import("./vite.config.ts");
  const rewrite = wsProxyOptions(config.server?.proxy?.["/ws"]).rewrite;
  expect(rewrite?.("/ws?token=evil")).toBe(`/ws?token=${"a".repeat(64)}`);
});

it("AGENT_OFFICE_READ_TOKEN이 없으면 프록시 경로를 그대로 둔다", async () => {
  const { default: config } = await import("./vite.config.ts");
  const rewrite = wsProxyOptions(config.server?.proxy?.["/ws"]).rewrite;
  expect(rewrite?.("/ws?token=evil")).toBe("/ws?token=evil");
});
