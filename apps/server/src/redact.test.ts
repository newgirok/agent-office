import { describe, expect, it } from "vitest";
import { BUBBLE_MAX, redact, redactAndTruncate } from "./redact.ts";

describe("redact", () => {
  it.each([
    [
      "private-key",
      "-----BEGIN RSA PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQ(잘림)",
      ["MIIE"],
    ],
    ["url-credentials", "https://alice:pw0rd123@example.com/api", ["pw0rd123"]],
    [
      "github-token",
      "export GH_TOKEN=ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      ["ghp_"],
    ],
    [
      "anthropic-key",
      "ANTHROPIC_API_KEY=sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      ["sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"],
    ],
    [
      "anthropic-key (oauth)",
      "token: sk-ant-oat01-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      ["sk-ant-oat01-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"],
    ],
    [
      "openai-key",
      "export OPENAI_API_KEY=sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ABCDEFGHIJKLMNOP",
      ["sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ABCDEFGHIJKLMNOP"],
    ],
    ["aws-access-key", "AKIAIOSFODNN7EXAMPLE", ["AKIAIOSFODNN7EXAMPLE"]],
    [
      "slack-token",
      "xoxb-1234567890123-1234567890123-abcdefghijklmnopqrstuvwxyz",
      ["abcdefghijklmnopqrstuvwxyz"],
    ],
    ["google-api-key", `AIza${"A".repeat(35)}`, [`AIza${"A".repeat(35)}`]],
    ["stripe-key", "sk_live_abcdefghij1234567890", ["abcdefghij1234567890"]],
    [
      "jwt",
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
      ["SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"],
    ],
    ["bearer", "curl -H 'Authorization: Bearer abc.def.ghi'", ["abc.def.ghi"]],
    ["secret-assignment", "password=hunter2 ./run", ["hunter2"]],
  ] as const)("%s: 가려야 할 값이 사라진다", (ruleName, input, forbidden) => {
    const result = redact(input);
    for (const needle of forbidden) {
      expect(result).not.toContain(needle);
    }
    expect(result).toContain(`[가림:${ruleName.split(" ")[0]}]`);
  });

  it.each([
    [
      "github.com은 github-token에 가려지지 않는다",
      "https://user:ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@github.com/x",
      "github.com",
    ],
  ] as const)("%s", (_label, input, mustContain) => {
    expect(redact(input)).toContain(mustContain);
  });

  it.each([
    ["일반 명령은 그대로", "git push origin main"],
    ["sk-learn 설치 안내는 그대로", "sk-learn 설치"],
    ["token이라는 평범한 단어는 그대로", "token 개수 세기"],
    ["AKIA로 시작하는 질문은 그대로", "AKIA가 뭐야"],
    ["private key라는 일반 단어는 그대로", "private key management"],
    ["user:pass@ 없는 URL은 그대로", "https://example.com/path"],
    ["gh[pousr]_ 형식이 아닌 gh는 그대로", "gh-pages 배포"],
    ["sk-ant- 뒤 하이픈이 없으면 그대로", "sk-ant 이야기"],
    ["xoxo는 xox[baprs]-가 아니므로 그대로", "xoxo 인사"],
    ["AIza 뒤 35자가 없으면 그대로", "AIza가 궁금해"],
    ["sk_live_ 뒤 밑줄이 없으면 그대로", "sk_live 할인"],
    ["eyJ로 시작하지 않으면 그대로", "eyes 감았다"],
    ["bear는 bearer가 아니므로 그대로", "bear in mind"],
    ["= 나 : 없는 password는 그대로", "my password is strong"],
  ] as const)("%s", (_label, input) => {
    expect(redact(input)).toBe(input);
  });

  it("redacts before truncating", () => {
    const s = "x".repeat(70) + " ghp_" + "a".repeat(36);
    expect(redactAndTruncate(s)).not.toMatch(/ghp_|aaaa/);
    expect(redactAndTruncate(s).length).toBeLessThanOrEqual(80);
  });
});

describe("redactAndTruncate", () => {
  it("uses BUBBLE_MAX by default", () => {
    expect(BUBBLE_MAX).toBe(80);
    const s = "x".repeat(200);
    const result = redactAndTruncate(s);
    expect(result.length).toBe(80);
    expect(result.endsWith("…")).toBe(true);
  });

  it("leaves short text untouched", () => {
    expect(redactAndTruncate("git push origin main")).toBe(
      "git push origin main",
    );
  });

  it("respects a custom max", () => {
    const result = redactAndTruncate("x".repeat(20), 10);
    expect(result.length).toBe(10);
    expect(result.endsWith("…")).toBe(true);
  });

  it("stays well under 100ms for 200,000-char inputs", () => {
    const inputs = ["a".repeat(200000), "=".repeat(200000)];
    for (const input of inputs) {
      const start = performance.now();
      redactAndTruncate(input);
      expect(performance.now() - start).toBeLessThan(100);
    }
  });

  it("never throws regardless of input shape", () => {
    const inputs = ["", " ", "\u0000", "🙂".repeat(1000), "-----BEGIN"];
    for (const input of inputs) {
      expect(() => redactAndTruncate(input)).not.toThrow();
    }
  });
});
