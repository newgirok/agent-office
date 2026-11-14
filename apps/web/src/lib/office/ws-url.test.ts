import { expect, it } from "vitest";
import { wsUrl } from "./ws-url.ts";

it("브리지가 없으면 같은 출처의 /ws(쿼리 없음)", () => {
  expect(wsUrl({ protocol: "http:", host: "127.0.0.1:4280" }, undefined)).toBe(
    "ws://127.0.0.1:4280/ws",
  );
});

it("https면 wss로 바꾼다", () => {
  expect(wsUrl({ protocol: "https:", host: "127.0.0.1:4280" }, undefined)).toBe(
    "wss://127.0.0.1:4280/ws",
  );
});

it("브리지가 있으면 readToken()을 쿼리 token으로 붙이고 인코딩한다", () => {
  const bridge: AgentOfficeBridge = {
    readToken: () => "a b",
    onVisibility: () => () => {},
  };
  expect(wsUrl({ protocol: "http:", host: "127.0.0.1:4280" }, bridge)).toBe(
    "ws://127.0.0.1:4280/ws?token=a%20b",
  );
});

it("readToken()이 예외를 던지면 화면이 죽지 않게 토큰 없는 URL로 돌아간다", () => {
  const bridge: AgentOfficeBridge = {
    readToken: () => {
      throw new Error("preload 통신 실패");
    },
    onVisibility: () => () => {},
  };
  expect(wsUrl({ protocol: "http:", host: "127.0.0.1:4280" }, bridge)).toBe(
    "ws://127.0.0.1:4280/ws",
  );
});
