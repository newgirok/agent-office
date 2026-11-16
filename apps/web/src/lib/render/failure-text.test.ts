// 막힘 말풍선 사람 말 — 설계 §2.2, Task 13 브리프 Step 1, Review Focus 3(S5).
import { describe, expect, it } from "vitest";
import {
  FAILED_DEFAULT,
  FAILURE_REASONS,
  failureText,
} from "./failure-text.ts";

const KINDS = [
  "rate_limit",
  "overloaded",
  "authentication_failed",
  "oauth_org_not_allowed",
  "account_on_hold",
  "billing_error",
  "invalid_request",
  "model_not_found",
  "server_error",
  "max_output_tokens",
  "cloud_credential_error",
  "unknown",
] as const;

it('"막힘: server_error" → "막혔어요 · 서버 오류"', () => {
  expect(failureText("막힘: server_error")).toBe("막혔어요 · 서버 오류");
});

it("StopFailure 오류 종류 12가지 모두 사람 말이 있고 서로 다르다", () => {
  expect(Object.keys(FAILURE_REASONS).sort()).toEqual([...KINDS].sort());
  const texts = KINDS.map((kind) => failureText(`막힘: ${kind}`));
  for (const text of texts) {
    expect(text.startsWith("막혔어요 · ")).toBe(true);
    expect(text.slice("막혔어요 · ".length).trim()).not.toBe("");
  }
  expect(new Set(texts).size).toBe(KINDS.length);
});

it('빈 글은 "막혔어요"', () => {
  expect(failureText("")).toBe("막혔어요");
  expect(FAILED_DEFAULT).toBe("막혔어요");
});

describe("모르는 모양은 받은 글 그대로", () => {
  it.each([
    "막힘: something_new",
    "막힘: server_error 추가",
    "<b>막힘</b>",
    "막힘:server_error",
    " 막힘: server_error",
  ])("%s", (text) => {
    expect(failureText(text)).toBe(text);
  });

  it.each(["막힘: constructor", "막힘: __proto__"])(
    "프로토타입 키 %s도 그대로",
    (text) => {
      expect(failureText(text)).toBe(text);
    },
  );
});
