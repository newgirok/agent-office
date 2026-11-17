import { describe, expect, it } from "vitest";
import { HOOK_ID_MAX, parseHookInput } from "./hook-input.ts";

describe("parseHookInput", () => {
  it("keeps only allowed tool_input keys", () => {
    const r = parseHookInput({
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "C:/w/app",
      tool_name: "Edit",
      tool_use_id: "t1",
      tool_input: {
        file_path: "src/a.ts",
        old_string: "SECRET",
        new_string: "x",
        content: "y",
      },
    });
    expect(r).toEqual({
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "C:/w/app",
      tool_name: "Edit",
      tool_use_id: "t1",
      tool_input: { file_path: "src/a.ts" },
    });
  });

  it("drops tool_response, prompt, message, last_assistant_message", () => {
    expect(
      parseHookInput({
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "c",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_response: { stdout: "token=abc" },
      }),
    ).not.toHaveProperty("tool_response");
    expect(
      parseHookInput({
        hook_event_name: "UserPromptSubmit",
        session_id: "s1",
        cwd: "c",
        prompt: "my password is x",
      }),
    ).not.toHaveProperty("prompt");
    expect(
      parseHookInput({
        hook_event_name: "Notification",
        session_id: "s1",
        cwd: "c",
        notification_type: "permission_prompt",
        message: "rm -rf",
      }),
    ).not.toHaveProperty("message");
    expect(
      parseHookInput({
        hook_event_name: "Stop",
        session_id: "s1",
        cwd: "c",
        last_assistant_message: "x",
      }),
    ).not.toHaveProperty("last_assistant_message");
  });

  it("keeps agent_id and agent_type for subagents", () => {
    const r = parseHookInput({
      hook_event_name: "SubagentStart",
      session_id: "s1",
      cwd: "c",
      agent_id: "a1",
      agent_type: "reviewer",
      last_assistant_message: "x",
    });
    expect(r).toEqual({
      hook_event_name: "SubagentStart",
      session_id: "s1",
      cwd: "c",
      agent_id: "a1",
      agent_type: "reviewer",
    });
  });

  it.each([
    null,
    "x",
    [],
    {},
    { hook_event_name: "CwdChanged", session_id: "s", cwd: "c" },
    { hook_event_name: "PreToolUse", session_id: 1, cwd: "c" },
  ])("returns null for invalid or unknown input %#", (raw) => {
    expect(parseHookInput(raw)).toBeNull();
  });

  it("accepts minimal valid PreToolUse", () => {
    expect(
      parseHookInput({
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "c",
        tool_name: "Read",
        tool_use_id: "t1",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid PostToolUse", () => {
    expect(
      parseHookInput({
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "c",
        tool_name: "Read",
        tool_use_id: "t1",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid PostToolUseFailure", () => {
    expect(
      parseHookInput({
        hook_event_name: "PostToolUseFailure",
        session_id: "s1",
        cwd: "c",
        tool_name: "Read",
        tool_use_id: "t1",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid PermissionRequest", () => {
    expect(
      parseHookInput({
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "c",
        tool_name: "Bash",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid Notification", () => {
    expect(
      parseHookInput({
        hook_event_name: "Notification",
        session_id: "s1",
        cwd: "c",
        notification_type: "idle_prompt",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid SessionStart", () => {
    expect(
      parseHookInput({
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "c",
        source: "startup",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid SessionEnd", () => {
    expect(
      parseHookInput({
        hook_event_name: "SessionEnd",
        session_id: "s1",
        cwd: "c",
        reason: "exit",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid SubagentStart", () => {
    expect(
      parseHookInput({
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "c",
        agent_id: "a1",
        agent_type: "reviewer",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid SubagentStop", () => {
    expect(
      parseHookInput({
        hook_event_name: "SubagentStop",
        session_id: "s1",
        cwd: "c",
        agent_id: "a1",
        agent_type: "reviewer",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid UserPromptSubmit", () => {
    expect(
      parseHookInput({
        hook_event_name: "UserPromptSubmit",
        session_id: "s1",
        cwd: "c",
      }),
    ).not.toBeNull();
  });

  it("accepts minimal valid Stop", () => {
    expect(
      parseHookInput({
        hook_event_name: "Stop",
        session_id: "s1",
        cwd: "c",
      }),
    ).not.toBeNull();
  });

  it("session_id가 HOOK_ID_MAX자면 받아들이고 그보다 길면 버린다", () => {
    const base = {
      hook_event_name: "SessionStart",
      cwd: "c",
      source: "startup",
    };
    expect(
      parseHookInput({ ...base, session_id: "a".repeat(HOOK_ID_MAX) }),
    ).not.toBeNull();
    expect(
      parseHookInput({ ...base, session_id: "a".repeat(HOOK_ID_MAX + 1) }),
    ).toBeNull();
  });

  it("agent_id가 HOOK_ID_MAX자면 받아들이고 그보다 길면 버린다", () => {
    const base = {
      hook_event_name: "SubagentStart",
      session_id: "s1",
      cwd: "c",
      agent_type: "reviewer",
    };
    expect(
      parseHookInput({ ...base, agent_id: "a".repeat(HOOK_ID_MAX) }),
    ).not.toBeNull();
    expect(
      parseHookInput({ ...base, agent_id: "a".repeat(HOOK_ID_MAX + 1) }),
    ).toBeNull();
  });

  it("accepts minimal valid StopFailure", () => {
    expect(
      parseHookInput({
        hook_event_name: "StopFailure",
        session_id: "s1",
        cwd: "c",
        error: "timeout",
      }),
    ).not.toBeNull();
  });
});
