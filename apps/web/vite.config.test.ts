import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("AGENT_OFFICE_WEB_PORT", "");
  vi.stubEnv("AGENT_OFFICE_SERVER_PORT", "");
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

it("defines __AGENT_OFFICE_SERVER_PORT__ for the client bundle", async () => {
  const { default: config } = await import("./vite.config.ts");
  expect(config.define).toEqual({
    __AGENT_OFFICE_SERVER_PORT__: JSON.stringify(4280),
  });
});
