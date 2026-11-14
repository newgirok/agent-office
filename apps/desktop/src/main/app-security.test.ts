import { describe, expect, it } from "vitest";
import {
  APP_PORT,
  CSP,
  WEB_PREFERENCES,
  isAppUrl,
  isRemoteDebuggingRequested,
} from "./app-security.ts";

describe("isAppUrl", () => {
  it("앱 주소(http://127.0.0.1:<port>/…)면 true", () => {
    expect(isAppUrl("http://127.0.0.1:4280/", 4280)).toBe(true);
    expect(isAppUrl("http://127.0.0.1:4280/assets/index.js", 4280)).toBe(true);
  });

  it("포트 뒤에 다른 호스트가 이어지면 false", () => {
    expect(isAppUrl("http://127.0.0.1:4280.evil.com/", 4280)).toBe(false);
    expect(isAppUrl("http://127.0.0.1:4280@evil.com/", 4280)).toBe(false);
  });

  it("다른 출처·스킴·포트면 false", () => {
    expect(isAppUrl("https://example.com", 4280)).toBe(false);
    expect(isAppUrl("file:///", 4280)).toBe(false);
    expect(isAppUrl("https://127.0.0.1:4280/", 4280)).toBe(false);
    expect(isAppUrl("http://localhost:4280/", 4280)).toBe(false);
    expect(isAppUrl("http://127.0.0.1:4281/", 4280)).toBe(false);
    expect(isAppUrl("http://127.0.0.1:42800/", 4280)).toBe(false);
    expect(isAppUrl("", 4280)).toBe(false);
  });
});

describe("WEB_PREFERENCES", () => {
  it("격리·샌드박스 켜고 Node 통합 끔(Electron 보안 체크리스트)", () => {
    expect(WEB_PREFERENCES).toEqual({
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    });
  });
});

describe("CSP", () => {
  it("설계 §3.2 — 자기 출처와 앱 포트 WS만, 인라인 스크립트는 허용하지 않는다", () => {
    expect(APP_PORT).toBe(4280);
    expect(CSP).toBe(
      "default-src 'self'; connect-src 'self' ws://127.0.0.1:4280; " +
        "img-src 'self' data:; style-src 'self' 'unsafe-inline'; " +
        "base-uri 'none'; form-action 'none'",
    );
  });
});

describe("isRemoteDebuggingRequested", () => {
  it("remote-debugging-port·remote-debugging-pipe 스위치가 있으면 true", () => {
    for (const name of ["remote-debugging-port", "remote-debugging-pipe"]) {
      expect(isRemoteDebuggingRequested((s) => s === name)).toBe(true);
    }
  });

  it("다른 스위치만 있으면 false", () => {
    expect(isRemoteDebuggingRequested((s) => s === "user-data-dir")).toBe(
      false,
    );
    expect(isRemoteDebuggingRequested(() => false)).toBe(false);
  });
});
