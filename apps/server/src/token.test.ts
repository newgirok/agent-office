import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  agentOfficeHome,
  createTokenProvider,
  readToken,
  tokenMatches,
} from "./token.ts";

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

// F5: 서버를 먼저 켜고(토큰 파일이 아직 없음) 나중에 hooks:install로 토큰 파일을 만들면,
// 재시작 없이도 다음 요청부터 그 토큰을 써야 한다 — 없을(null) 때만 다시 읽고, 한 번 값을
// 찾으면 그 뒤로는(파일이 바뀌어도) 캐시한 값을 그대로 쓴다.
describe("createTokenProvider", () => {
  const dirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), "agent-office-token-provider-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("토큰 파일이 없으면 null을 돌려준다", () => {
    const home = makeTempDir();
    const getToken = createTokenProvider(home);
    expect(getToken()).toBeNull();
  });

  it("처음엔 없었다가 나중에 토큰 파일이 생기면(재시작 없이) 다음 호출에서 읽어온다", () => {
    const home = makeTempDir();
    const getToken = createTokenProvider(home);
    expect(getToken()).toBeNull();

    writeFileSync(join(home, "token"), "late-token");

    expect(getToken()).toBe("late-token");
  });

  it("한 번 읽은 값이 있으면 파일이 바뀌어도 캐시한 값을 그대로 쓴다", () => {
    const home = makeTempDir();
    writeFileSync(join(home, "token"), "first-token");
    const getToken = createTokenProvider(home);
    expect(getToken()).toBe("first-token");

    writeFileSync(join(home, "token"), "second-token");

    expect(getToken()).toBe("first-token");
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
