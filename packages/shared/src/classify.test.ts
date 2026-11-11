import { describe, expect, it } from "vitest";
import { classifyTool } from "./classify.ts";

describe("classifyTool", () => {
  it.each([
    ["Read", "read"],
    ["Grep", "search"],
    ["Glob", "search"],
    ["LSP", "search"],
    ["WebSearch", "fetch"],
    ["WebFetch", "fetch"],
    ["Edit", "edit"],
    ["Write", "edit"],
    ["NotebookEdit", "edit"],
    ["Bash", "execute"],
    ["PowerShell", "execute"],
    ["Agent", "delegate"],
    ["Task", "delegate"],
    ["SendMessage", "delegate"],
    ["TodoWrite", "think"],
    ["EnterPlanMode", "think"],
    ["ExitPlanMode", "think"],
    ["mcp__gmail__send_email", "send"],
    ["mcp__calendar__delete_event", "delete"],
    ["mcp__notion__create_page", "edit"],
    ["mcp__drive__search_files", "search"],
    ["mcp__slack__list_channels", "read"],
    ["mcp__x__frobnicate", "other"],
    ["Skill", "other"],
    ["mcp__x__get_edition", "read"],
    ["mcp__x__list_posts", "read"],
    ["mcp__x__readme_update", "edit"],
    ["mcp__x__unread_count", "other"],
    ["mcp__x__sendMessage", "send"],
    ["mcp__x__createIssue", "edit"],
    ["mcp__x__delete_file", "delete"],
  ] as const)("classifies %s as %s", (toolName, activity) => {
    expect(classifyTool(toolName)).toBe(activity);
  });
});
