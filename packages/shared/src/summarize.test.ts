import { describe, expect, it } from "vitest";
import { summarizeTool } from "./summarize.ts";

describe("summarizeTool", () => {
  it("summarizes Read by file name", () => {
    expect(summarizeTool("Read", { file_path: "C:/w/app/src/auth.ts" })).toBe(
      "auth.ts 읽는 중",
    );
  });

  it("summarizes Grep by pattern", () => {
    expect(summarizeTool("Grep", { pattern: "useSession" })).toBe(
      '"useSession" 찾는 중',
    );
  });

  it("summarizes Edit/Write by file name", () => {
    expect(summarizeTool("Edit", { file_path: "src/relay.ts" })).toBe(
      "relay.ts 고치는 중",
    );
    expect(summarizeTool("Write", { file_path: "src/relay.ts" })).toBe(
      "relay.ts 고치는 중",
    );
  });

  it("summarizes Bash by the command's first line", () => {
    expect(summarizeTool("Bash", { command: "pnpm test\necho done" })).toBe(
      "pnpm test 실행 중",
    );
  });

  it("Bash는 description 첫 줄을 그대로", () => {
    expect(
      summarizeTool("Bash", {
        command: "git status",
        description: "작업 트리 상태 확인",
      }),
    ).toBe("작업 트리 상태 확인");
    expect(
      summarizeTool("PowerShell", {
        command: "ls",
        description: "Show files\nmore",
      }),
    ).toBe("Show files");
  });

  it("description이 비었거나 공백·빈 첫 줄이면 명령 첫 줄", () => {
    expect(
      summarizeTool("Bash", { command: "pnpm test", description: "   " }),
    ).toBe("pnpm test 실행 중");
    expect(
      summarizeTool("Bash", {
        command: "pnpm test",
        description: "\n둘째 줄",
      }),
    ).toBe("pnpm test 실행 중");
    expect(summarizeTool("Bash", { command: "pnpm test" })).toBe(
      "pnpm test 실행 중",
    );
  });

  it("description이 서식 문자뿐이면 명령 첫 줄(가리기에서 지워져 빈 말풍선이 되지 않게)", () => {
    const zwsp = String.fromCharCode(0x200b);
    expect(
      summarizeTool("Bash", {
        command: "pnpm test",
        description: ` ${zwsp}${zwsp} `,
      }),
    ).toBe("pnpm test 실행 중");
  });

  it("description이 기본 무시 문자(한글 채움 U+3164)뿐이면 명령 첫 줄", () => {
    const hangulFiller = String.fromCharCode(0x3164);
    expect(
      summarizeTool("Bash", {
        command: "pnpm test",
        description: hangulFiller + hangulFiller,
      }),
    ).toBe("pnpm test 실행 중");
  });

  it("description이 제어 문자(BEL·BS)뿐이면 명령 첫 줄", () => {
    const bel = String.fromCharCode(0x07);
    const bs = String.fromCharCode(0x08);
    expect(
      summarizeTool("Bash", {
        command: "pnpm test",
        description: bel + bs,
      }),
    ).toBe("pnpm test 실행 중");
  });

  it("description에 서식 문자뿐 아니라 글자가 남으면 지금처럼 description을 그대로 쓴다", () => {
    const zwsp = String.fromCharCode(0x200b);
    expect(
      summarizeTool("Bash", {
        command: "pnpm test",
        description: zwsp + "확인",
      }),
    ).toBe(zwsp + "확인");
  });

  it("summarizes WebSearch by query", () => {
    expect(summarizeTool("WebSearch", { query: "foo" })).toBe("웹 검색: foo");
  });

  it("summarizes WebFetch by the URL's host", () => {
    expect(
      summarizeTool("WebFetch", { url: "https://docs.example.com/a?b=c" }),
    ).toBe("웹 읽기: docs.example.com");
  });

  it("falls back to the tool name when WebFetch's URL is malformed", () => {
    expect(summarizeTool("WebFetch", { url: "not a url" })).toBe("WebFetch");
  });

  it("summarizes Agent by subagent_type, falling back to description", () => {
    expect(summarizeTool("Agent", { subagent_type: "reviewer" })).toBe(
      "reviewer에게 맡김",
    );
    expect(summarizeTool("Agent", { description: "리뷰 진행" })).toBe(
      "리뷰 진행에게 맡김",
    );
  });

  it("keeps the file name only, with the dot-file name untouched", () => {
    expect(summarizeTool("Read", { file_path: "C:/w/.env.local" })).toBe(
      ".env.local 읽는 중",
    );
  });

  it("summarizes MCP tools as server · tool", () => {
    expect(summarizeTool("mcp__gmail__send_email", {})).toBe(
      "gmail · send_email",
    );
  });

  it("falls back to the tool name when no material is present", () => {
    expect(summarizeTool("Edit", {})).toBe("Edit");
  });
});
