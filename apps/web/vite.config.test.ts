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
  const { default: config, WS_PROXY_CONTEXT } =
    await import("./vite.config.ts");
  const proxy = wsProxyOptions(config.server?.proxy?.[WS_PROXY_CONTEXT]);
  expect(proxy).toMatchObject({
    target: "ws://127.0.0.1:4280",
    ws: true,
    changeOrigin: true,
  });
});

it("AGENT_OFFICE_READ_TOKEN이 있으면 프록시 경로의 기존 token을 지우고 그 값 하나만 붙인다(덧붙이지 않음)", async () => {
  vi.stubEnv("AGENT_OFFICE_READ_TOKEN", "a".repeat(64));
  const { default: config, WS_PROXY_CONTEXT } =
    await import("./vite.config.ts");
  const rewrite = wsProxyOptions(
    config.server?.proxy?.[WS_PROXY_CONTEXT],
  ).rewrite;
  expect(rewrite?.("/ws?token=evil")).toBe(`/ws?token=${"a".repeat(64)}`);
});

it("AGENT_OFFICE_READ_TOKEN이 없으면 프록시 경로를 그대로 둔다", async () => {
  const { default: config, WS_PROXY_CONTEXT } =
    await import("./vite.config.ts");
  const rewrite = wsProxyOptions(
    config.server?.proxy?.[WS_PROXY_CONTEXT],
  ).rewrite;
  expect(rewrite?.("/ws?token=evil")).toBe("/ws?token=evil");
});

it("프록시 경로 매칭은 정확히 /ws·/ws?…만이고, /ws/… 같은 다른 경로는 안 받는다", async () => {
  const { WS_PROXY_CONTEXT } = await import("./vite.config.ts");
  const matcher = new RegExp(WS_PROXY_CONTEXT);
  expect(matcher.test("/ws")).toBe(true);
  expect(matcher.test("/ws?token=abc")).toBe(true);
  expect(matcher.test("/ws/../events")).toBe(false);
  expect(matcher.test("/ws/evil")).toBe(false);
  expect(matcher.test("/wsx")).toBe(false);
});

it("업그레이드가 아닌 보통 HTTP 요청(res가 있음)은 bypass가 false를 돌려줘 프록시하지 않는다", async () => {
  const { default: config, WS_PROXY_CONTEXT } =
    await import("./vite.config.ts");
  const bypass = wsProxyOptions(
    config.server?.proxy?.[WS_PROXY_CONTEXT],
  ).bypass;
  const fakeReq = {} as Parameters<NonNullable<typeof bypass>>[0];
  const fakeRes = {} as Parameters<NonNullable<typeof bypass>>[1];
  const fakeOpts = {} as Parameters<NonNullable<typeof bypass>>[2];
  expect(await bypass?.(fakeReq, fakeRes, fakeOpts)).toBe(false);
});

it("업그레이드 요청(res가 없음)은 bypass가 false가 아니어서 그대로 프록시된다", async () => {
  const { default: config, WS_PROXY_CONTEXT } =
    await import("./vite.config.ts");
  const bypass = wsProxyOptions(
    config.server?.proxy?.[WS_PROXY_CONTEXT],
  ).bypass;
  const fakeReq = {} as Parameters<NonNullable<typeof bypass>>[0];
  const fakeOpts = {} as Parameters<NonNullable<typeof bypass>>[2];
  expect(await bypass?.(fakeReq, undefined, fakeOpts)).not.toBe(false);
});

it("office-3d 에셋은 크기와 상관없이 늘 파일로 내보내고(data: URL 금지), 다른 에셋은 Vite 기본에 맡긴다", async () => {
  const { default: config } = await import("./vite.config.ts");
  const limit = config.build?.assetsInlineLimit;
  if (typeof limit !== "function") {
    throw new Error("build.assetsInlineLimit이 함수가 아닙니다");
  }
  const empty = Buffer.alloc(0);
  const windowsPath = ["C:", "x", "src", "assets", "office-3d", "a.glb"].join(
    String.fromCharCode(0x5c), // 역슬래시 — Windows 경로 구분자
  );
  expect(limit("/x/src/assets/office-3d/a.png", empty)).toBe(false);
  expect(limit(windowsPath, empty)).toBe(false);
  expect(limit("/x/src/assets/other/a.png", empty)).toBeUndefined();
});
