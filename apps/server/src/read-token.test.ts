import { describe, expect, it } from "vitest";
import {
  createReadToken,
  pickReadToken,
  readTokenMatches,
} from "./read-token.ts";

describe("createReadToken", () => {
  it("32바이트 난수 — 소문자 hex 64자", () => {
    expect(createReadToken()).toMatch(/^[0-9a-f]{64}$/);
  });

  it("부를 때마다 다르다", () => {
    expect(createReadToken()).not.toBe(createReadToken());
  });
});

describe("readTokenMatches", () => {
  it("같으면 true", () => {
    expect(readTokenMatches("abc", "abc")).toBe(true);
  });

  it("없으면(null) false", () => {
    expect(readTokenMatches("abc", null)).toBe(false);
  });

  it("한 글자만 달라도 false", () => {
    expect(readTokenMatches("abc", "abd")).toBe(false);
  });

  it("길이가 달라도 던지지 않고 false", () => {
    expect(readTokenMatches("abc", "abcd")).toBe(false);
    expect(readTokenMatches("abc", "")).toBe(false);
  });

  it("빈 기대값은 빈 값과도 맞지 않는다", () => {
    expect(readTokenMatches("", "")).toBe(false);
  });
});

describe("pickReadToken — AGENT_OFFICE_READ_TOKEN 모양 확인", () => {
  const VALID = "0123456789abcdef".repeat(4);

  it("소문자 hex 64자면 그 값을 쓴다", () => {
    expect(pickReadToken(VALID)).toEqual({ token: VALID, rejected: false });
  });

  it.each([
    ["1", true],
    ["0123456789ABCDEF".repeat(4), true],
    [`${VALID}0`, true],
    [` ${VALID}`, true],
    ["", false],
    [undefined, false],
  ])("%j → 새로 만든다(rejected %s)", (value, rejected) => {
    const picked = pickReadToken(value);
    expect(picked.token).toMatch(/^[0-9a-f]{64}$/);
    expect(picked.token).not.toBe(value);
    expect(picked.rejected).toBe(rejected);
  });
});
