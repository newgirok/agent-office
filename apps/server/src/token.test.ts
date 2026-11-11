import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agentOfficeHome, readToken, tokenMatches } from "./token.ts";

describe("agentOfficeHome", () => {
  it("AGENT_OFFICE_HOME이 있으면 그 경로를 쓴다", () => {
    expect(agentOfficeHome({ AGENT_OFFICE_HOME: "/tmp/x" }, "/home/user")).toBe(
      "/tmp/x",
    );
  });

  it("AGENT_OFFICE_HOME이 없으면 홈 폴더 아래 .agent-office", () => {
    expect(agentOfficeHome({}, "/home/user")).toBe(
      join("/home/user", ".agent-office"),
    );
  });

  it("AGENT_OFFICE_HOME이 빈 문자열이면 기본값을 쓴다", () => {
    expect(agentOfficeHome({ AGENT_OFFICE_HOME: "" }, "/home/user")).toBe(
      join("/home/user", ".agent-office"),
    );
  });
});

describe("readToken", () => {
  const dirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-token-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("token 파일이 있으면 내용을 돌려준다(앞뒤 공백 제거)", () => {
    const home = makeTempDir();
    writeFileSync(join(home, "token"), "abc123\n");
    expect(readToken(home)).toBe("abc123");
  });

  it("token 파일이 없으면 null", () => {
    const home = makeTempDir();
    expect(readToken(home)).toBeNull();
  });

  it("token 파일이 비어 있으면 null", () => {
    const home = makeTempDir();
    writeFileSync(join(home, "token"), "   \n");
    expect(readToken(home)).toBeNull();
  });
});

describe("tokenMatches", () => {
  it("맞는 토큰이면 true", () => {
    expect(tokenMatches("secret-token", "Bearer secret-token")).toBe(true);
  });

  it("틀린 토큰이면 false", () => {
    expect(tokenMatches("secret-token", "Bearer wrong-token")).toBe(false);
  });

  it("길이가 다른 토큰이어도 안전하게 false", () => {
    expect(tokenMatches("secret-token", "Bearer short")).toBe(false);
    expect(
      tokenMatches("secret-token", "Bearer this-is-a-much-longer-token"),
    ).toBe(false);
  });

  it("Bearer 접두사가 없으면 false", () => {
    expect(tokenMatches("secret-token", "secret-token")).toBe(false);
  });

  it("authorization이 undefined면 false", () => {
    expect(tokenMatches("secret-token", undefined)).toBe(false);
  });

  it("expected가 빈 문자열이면 무엇과도 안 맞는다(빈 값끼리도 false)", () => {
    expect(tokenMatches("", "Bearer ")).toBe(false);
    expect(tokenMatches("", "Bearer anything")).toBe(false);
    expect(tokenMatches("", undefined)).toBe(false);
  });
});
