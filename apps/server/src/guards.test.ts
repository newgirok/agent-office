import { describe, expect, it } from "vitest";
import { isAllowedHost, isAllowedOrigin } from "./guards.ts";

describe("isAllowedOrigin — 화면 포트 목록", () => {
  it("목록의 어느 포트든 127.0.0.1이면 허용", () => {
    expect(isAllowedOrigin("http://127.0.0.1:4280", [4281, 4280])).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1:4281", [4281, 4280])).toBe(true);
  });

  it("목록의 포트면 localhost도 허용", () => {
    expect(isAllowedOrigin("http://localhost:4280", [4281, 4280])).toBe(true);
  });

  it("목록에 없는 포트는 거절", () => {
    expect(isAllowedOrigin("http://127.0.0.1:4282", [4281])).toBe(false);
  });

  it("Origin이 없으면 거절", () => {
    expect(isAllowedOrigin(undefined, [4281])).toBe(false);
  });

  it("빈 목록이면 무엇이든 거절", () => {
    expect(isAllowedOrigin("http://127.0.0.1:4281", [])).toBe(false);
  });

  it("https·다른 호스트·꼬리 붙은 값은 거절", () => {
    expect(isAllowedOrigin("https://127.0.0.1:4281", [4281])).toBe(false);
    expect(isAllowedOrigin("http://evil.com:4281", [4281])).toBe(false);
    expect(isAllowedOrigin("http://127.0.0.1:4281/", [4281])).toBe(false);
  });
});

describe("isAllowedHost", () => {
  it("서버 포트의 127.0.0.1·localhost만 허용", () => {
    expect(isAllowedHost("127.0.0.1:4280", 4280)).toBe(true);
    expect(isAllowedHost("localhost:4280", 4280)).toBe(true);
    expect(isAllowedHost("evil.com:4280", 4280)).toBe(false);
    expect(isAllowedHost(undefined, 4280)).toBe(false);
  });
});
