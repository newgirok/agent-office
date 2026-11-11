import { expect, it } from "vitest";
import config from "./vite.config.ts";

it("dev and preview servers listen on 127.0.0.1:4281 without falling back to another port", () => {
  for (const server of [config.server, config.preview]) {
    expect(server).toMatchObject({
      host: "127.0.0.1",
      port: 4281,
      strictPort: true,
    });
  }
});
