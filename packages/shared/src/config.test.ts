import { describe, expect, it } from "vitest";
import { DEFAULT_PORTS, HOST, readPorts } from "./config.ts";

describe("config", () => {
  it("fixes host to loopback", () => {
    expect(HOST).toBe("127.0.0.1");
  });

  it("uses default ports when env is empty", () => {
    expect(readPorts({})).toEqual({ server: 4280, web: 4281 });
    expect(DEFAULT_PORTS).toEqual({ server: 4280, web: 4281 });
  });

  it("treats empty string as unset", () => {
    expect(readPorts({ AGENT_OFFICE_SERVER_PORT: "" }).server).toBe(4280);
  });

  it("overrides ports from env", () => {
    expect(
      readPorts({
        AGENT_OFFICE_SERVER_PORT: "5000",
        AGENT_OFFICE_WEB_PORT: "5001",
      }),
    ).toEqual({
      server: 5000,
      web: 5001,
    });
  });

  it.each(["abc", "0", "65536", "4280.5", "-1", " 4280"])(
    "rejects invalid port %j",
    (value) => {
      expect(() => readPorts({ AGENT_OFFICE_WEB_PORT: value })).toThrow(
        /AGENT_OFFICE_WEB_PORT/,
      );
    },
  );

  it("ignores host-like env vars", () => {
    expect(
      readPorts({ HOST: "0.0.0.0", AGENT_OFFICE_HOST: "0.0.0.0" }),
    ).toEqual({ server: 4280, web: 4281 });
  });
});
