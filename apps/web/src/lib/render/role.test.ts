import { describe, expect, it } from "vitest";
import { roleOf } from "./role.ts";

describe("roleOf", () => {
  it("메인(agentId === null) — crown·팀장", () => {
    expect(roleOf({ agentId: null, agentType: null })).toEqual({
      icon: "crown",
      text: "팀장",
    });
  });

  it.each([
    ["general-purpose", "hammer", "개발자"],
    ["reviewer", "glasses", "리뷰어"],
    ["Reviewer", "glasses", "리뷰어"],
    ["code-reviewer", "glasses", "리뷰어"],
    ["superpowers:code-reviewer", "glasses", "리뷰어"],
    ["security", "shield", "보안 담당"],
    ["Explore", "compass", "조사원"],
    ["Plan", "set-square", "설계자"],
    ["docs-writer", "book", "문서 담당"],
  ])("%s → %s·%s", (agentType, icon, text) => {
    expect(roleOf({ agentId: "x", agentType })).toEqual({ icon, text });
  });

  it("아는 종류 밖은 ring + 원래 글의 마지막 : 뒤(대소문자 그대로)", () => {
    expect(roleOf({ agentId: "x", agentType: "plugin:My-Agent" })).toEqual({
      icon: "ring",
      text: "My-Agent",
    });
    expect(roleOf({ agentId: "x", agentType: "chore" })).toEqual({
      icon: "ring",
      text: "chore",
    });
  });

  it("agentType이 __proto__·constructor면 ROLE_TABLE 프로토타입 값이 아니라 ring + 원래 글", () => {
    expect(roleOf({ agentId: "x", agentType: "__proto__" })).toEqual({
      icon: "ring",
      text: "__proto__",
    });
    expect(roleOf({ agentId: "x", agentType: "constructor" })).toEqual({
      icon: "ring",
      text: "constructor",
    });
  });

  it("agentType이 null이거나 : 뒤가 빈 글이면 ring + 서브", () => {
    expect(roleOf({ agentId: "x", agentType: null })).toEqual({
      icon: "ring",
      text: "서브",
    });
    expect(roleOf({ agentId: "x", agentType: "x:" })).toEqual({
      icon: "ring",
      text: "서브",
    });
  });
});
