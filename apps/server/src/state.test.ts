import { describe, expect, it } from "vitest";
import type { HookInput } from "@agent-office/shared";
import {
  createOfficeState,
  ENDED_MEMORY_MS,
  FINISHED_TOOL_MEMORY_MS,
  MAX_SESSION_AGE_MS,
  PERMISSION_PRE_GRACE_MS,
  QUIET_SESSION_MS,
  type EventMeta,
} from "./state.ts";

const noBranch = (): string | null => null;

function meta(receivedAt: number, sentAt: number | null = null): EventMeta {
  return { receivedAt, sentAt };
}

describe("createOfficeState — 상태 규칙 표", () => {
  it("SessionStart → 메인 행이 생기고 idle", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: "/w",
      source: "startup",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        key: "s1",
        sessionId: "s1",
        agentId: null,
        agentType: null,
        status: "idle",
        waitingReason: null,
        activity: null,
        bubble: "쉬는 중",
      },
    });
  });

  it("UserPromptSubmit → working/think, 말풍선 없음", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "UserPromptSubmit",
      session_id: "s1",
      cwd: "/w",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        status: "working",
        activity: "think",
        waitingReason: null,
        bubble: "",
      },
    });
  });

  it("PreToolUse → working/classifyTool, 말풍선은 summarizeTool 결과", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Read",
      tool_use_id: "t1",
      tool_input: { file_path: "/tmp/foo.txt" },
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        status: "working",
        activity: "read",
        waitingReason: null,
        bubble: "foo.txt 읽는 중",
      },
    });
  });

  it("PreToolUse(AskUserQuestion) → waiting/question, 말풍선 답을 기다림", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "AskUserQuestion",
      tool_use_id: "t1",
      tool_input: {},
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        status: "waiting",
        waitingReason: "question",
        activity: null,
        bubble: "답을 기다림",
      },
    });
  });

  it.each(["PostToolUse", "PostToolUseFailure"] as const)(
    "%s → working/think, 기다림 풀림, 말풍선 없음",
    (eventName) => {
      const state = createOfficeState({ branchOf: noBranch });
      state.apply(
        {
          hook_event_name: "PermissionRequest",
          session_id: "s1",
          cwd: "/w",
          tool_name: "Bash",
          tool_input: {},
        },
        meta(100),
      );

      const input: HookInput = {
        hook_event_name: eventName,
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      };
      const [message] = state.apply(input, meta(200));
      expect(message).toMatchObject({
        type: "upsert",
        agent: {
          status: "working",
          activity: "think",
          waitingReason: null,
          bubble: "",
        },
      });
    },
  );

  it("PermissionRequest → waiting/permission, 말풍선 승인 기다림: <도구>", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "PermissionRequest",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Bash",
      tool_input: {},
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        status: "waiting",
        waitingReason: "permission",
        activity: null,
        bubble: "승인 기다림: Bash",
      },
    });
  });

  it("ExitPlanMode: PreToolUse는 생각 중, PermissionRequest가 와야 계획 승인 기다림", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const pre: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "ExitPlanMode",
      tool_use_id: "t1",
      tool_input: {},
    };
    const [preMessage] = state.apply(pre, meta(100));
    expect(preMessage).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "think" },
    });

    const permission: HookInput = {
      hook_event_name: "PermissionRequest",
      session_id: "s1",
      cwd: "/w",
      tool_name: "ExitPlanMode",
      tool_input: {},
    };
    const [permissionMessage] = state.apply(permission, meta(200));
    expect(permissionMessage).toMatchObject({
      type: "upsert",
      agent: {
        status: "waiting",
        waitingReason: "permission",
        bubble: "계획 승인 기다림",
      },
    });
  });

  it("Notification(permission_prompt) → waiting/permission, 도구 이름은 마지막 Pre에서", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "permission_prompt",
    };
    const [message] = state.apply(input, meta(200));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        status: "waiting",
        waitingReason: "permission",
        bubble: "승인 기다림: Bash",
      },
    });
  });

  it.each([
    "agent_needs_input",
    "elicitation_dialog",
    "elicitation_url_dialog",
  ] as const)("Notification(%s) → waiting/question", (notificationType) => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: notificationType,
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        status: "waiting",
        waitingReason: "question",
        bubble: "답을 기다림",
      },
    });
  });

  it("Stop 뒤 Notification(idle_prompt) → done 그대로(메시지 없음), 말풍선 다 했어요, 다음은?", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      { hook_event_name: "Stop", session_id: "s1", cwd: "/w" },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "idle_prompt",
    };
    const result = state.apply(input, meta(200));
    expect(result).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({
      status: "done",
      bubble: "다 했어요, 다음은?",
    });
  });

  it("Esc로 끊겨 Stop 없이 끝난 작업 뒤 idle_prompt → done", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: "/w" },
      meta(100),
    );
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(150),
    );

    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "idle_prompt",
    };
    const [message] = state.apply(input, meta(200));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "done" },
    });
  });

  it("질문 창을 Esc로 끊은 뒤 idle_prompt → done, waitingReason은 null", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "AskUserQuestion",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "idle_prompt",
    };
    const [message] = state.apply(input, meta(200));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "done", waitingReason: null },
    });
  });

  it("StopFailure 뒤 idle_prompt → failed 그대로(메시지 없음)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "StopFailure",
        session_id: "s1",
        cwd: "/w",
        error: "timeout",
      },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "idle_prompt",
    };
    const result = state.apply(input, meta(200));
    expect(result).toEqual([]);
    expect(state.snapshot()[0]?.status).toBe("failed");
  });

  it("SessionStart 뒤 idle_prompt → done(막 시작한 세션도 사용자 차례)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "idle_prompt",
    };
    const [message] = state.apply(input, meta(200));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "done", bubble: "다 했어요, 다음은?" },
    });
  });

  it("그 밖의 Notification은 버린다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "something_else",
    };

    expect(state.apply(input, meta(100))).toEqual([]);
    expect(state.snapshot()).toEqual([]);
  });

  it("Stop → done, 말풍선 다 했어요, 다음은?", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "Stop",
      session_id: "s1",
      cwd: "/w",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "done", bubble: "다 했어요, 다음은?" },
    });
  });

  it("StopFailure → failed, 말풍선 막힘: <error 종류>", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "StopFailure",
      session_id: "s1",
      cwd: "/w",
      error: "timeout",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "failed", bubble: "막힘: timeout" },
    });
  });

  it("SubagentStart → 서브에이전트 행 생김(key = sessionId:agentId)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "SubagentStart",
      session_id: "s1",
      cwd: "/w",
      agent_id: "a1",
      agent_type: "general-purpose",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: {
        key: "s1:a1",
        agentId: "a1",
        agentType: "general-purpose",
        status: "idle",
      },
    });
  });

  it("SubagentStop → 서브에이전트 행 없어짐(remove)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        agent_type: "general-purpose",
      },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "SubagentStop",
      session_id: "s1",
      cwd: "/w",
      agent_id: "a1",
    };
    expect(state.apply(input, meta(200))).toEqual([
      { type: "remove", key: "s1:a1" },
    ]);
    expect(state.snapshot()).toEqual([]);
  });

  it("SessionEnd → 그 세션의 행 모두 없어짐", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(100),
    );
    state.apply(
      {
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        agent_type: "general-purpose",
      },
      meta(100),
    );

    const input: HookInput = {
      hook_event_name: "SessionEnd",
      session_id: "s1",
      cwd: "/w",
      reason: "clear",
    };
    const result = state.apply(input, meta(200));
    expect(result).toHaveLength(2);
    expect(
      result.map((m) => (m.type === "remove" ? m.key : null)).sort(),
    ).toEqual(["s1", "s1:a1"].sort());
    expect(state.snapshot()).toEqual([]);
  });
});

describe("createOfficeState — 순서 뒤바뀜·그 밖의 규칙", () => {
  it("SessionStart 없이 PreToolUse가 와도 행이 생긴다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Bash",
      tool_use_id: "t1",
      tool_input: {},
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({ type: "upsert", agent: { key: "s1" } });
    expect(state.snapshot()).toHaveLength(1);
  });

  it("같은 tool_use_id의 PostToolUse가 먼저 오고 PreToolUse가 늦게 오면 늦은 Pre는 무시한다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(100),
    );

    const lateInput: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Bash",
      tool_use_id: "t1",
      tool_input: {},
    };
    expect(state.apply(lateInput, meta(150))).toEqual([]);
  });

  it("FINISHED_TOOL_MEMORY_MS가 지나면 같은 tool_use_id의 Pre를 다시 받는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(100),
    );

    const lateInput: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Bash",
      tool_use_id: "t1",
      tool_input: {},
    };
    const result = state.apply(
      lateInput,
      meta(100 + FINISHED_TOOL_MEMORY_MS + 1),
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ type: "upsert" });
  });

  it("sweep(now)은 만료된(60초 지난) 끝난 도구 기억을 지운다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(100),
    );

    // sweep에서 만료분을 지우면, 60초가 아직 안 지난 receivedAt으로 와도(sweep이 없었다면
    // 막혔을 시각) 더는 "끝남" 기억이 없어 상태가 바뀐다.
    state.sweep(100 + FINISHED_TOOL_MEMORY_MS + 1);

    const lateInput: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Bash",
      tool_use_id: "t1",
      tool_input: {},
    };
    const result = state.apply(lateInput, meta(200));
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ type: "upsert" });
  });

  // 설계 §3.3-3(Task 2): SessionEnd 뒤 60초는 세션 전체가 "끝남"으로 기억되어 어떤 이벤트도
  // 행을 다시 만들지 않는다 — 예전에는 같은 tool_use_id의 늦은 Pre가 새 행을 만들었지만,
  // 이제는 세션 가드가 먼저 걸려 버린다(아래 "유령 세션" 테스트와 같은 규칙).
  it("SessionEnd 뒤에는 같은 tool_use_id의 늦은 PreToolUse도 세션 가드에 막혀 버려진다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(100),
    );

    state.apply(
      {
        hook_event_name: "SessionEnd",
        session_id: "s1",
        cwd: "/w",
        reason: "clear",
      },
      meta(150),
    );

    const lateInput: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      cwd: "/w",
      tool_name: "Bash",
      tool_use_id: "t1",
      tool_input: {},
    };
    const result = state.apply(lateInput, meta(200));
    expect(result).toEqual([]);
    expect(state.snapshot()).toEqual([]);
  });

  // 설계 §2.6: forgetFinishedToolsForSession은 그 세션 것만 지운다 — 다른 세션의
  // "끝난 도구" 기억은 SessionEnd 뒤에도 남아, 같은 tool_use_id의 늦은 PreToolUse를
  // 계속 막는다.
  it("SessionEnd는 그 세션의 끝난 도구 기억만 지우고 다른 세션 것은 남긴다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(100),
    );
    state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s2",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t2",
      },
      meta(100),
    );

    state.apply(
      {
        hook_event_name: "SessionEnd",
        session_id: "s1",
        cwd: "/w",
        reason: "clear",
      },
      meta(150),
    );

    const lateInputForS2: HookInput = {
      hook_event_name: "PreToolUse",
      session_id: "s2",
      cwd: "/w",
      tool_name: "Bash",
      tool_use_id: "t2",
      tool_input: {},
    };
    expect(state.apply(lateInputForS2, meta(200))).toEqual([]);
  });

  it("도구 이름을 전혀 못 찾으면 PermissionRequest 말풍선은 콜론 없이 승인 기다림", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "PermissionRequest",
      session_id: "s1",
      cwd: "/w",
      tool_name: "",
      tool_input: {},
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { bubble: "승인 기다림" },
    });
  });

  it("도구 이름을 전혀 못 찾으면 Notification(permission_prompt) 말풍선도 콜론 없이 승인 기다림", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "Notification",
      session_id: "s1",
      cwd: "/w",
      notification_type: "permission_prompt",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { bubble: "승인 기다림" },
    });
  });

  it("sweep(now): 마지막 이벤트로부터 30분이 지난 세션만 remove", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(1_000),
    );
    state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s2",
        cwd: "/w",
        source: "startup",
      },
      meta(1_000 + QUIET_SESSION_MS),
    );

    const stillQuiet = state.sweep(1_000 + QUIET_SESSION_MS);
    expect(stillQuiet).toEqual([]);

    const result = state.sweep(1_000 + QUIET_SESSION_MS + 1);
    expect(result).toEqual([{ type: "remove", key: "s1" }]);
    expect(state.snapshot().map((a) => a.sessionId)).toEqual(["s2"]);
  });

  it("sweep: done 행이 있는 세션은 31분 뒤에도 지우지 않는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      { hook_event_name: "Stop", session_id: "s1", cwd: "/w" },
      meta(1_000),
    );

    const result = state.sweep(1_000 + 31 * 60_000);
    expect(result).toEqual([]);
    expect(state.snapshot()).toHaveLength(1);
  });

  it("sweep: waiting 행이 있는 세션은 31분 뒤에도 지우지 않는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "AskUserQuestion",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_000),
    );

    const result = state.sweep(1_000 + 31 * 60_000);
    expect(result).toEqual([]);
    expect(state.snapshot()).toHaveLength(1);
  });

  it("sweep: failed 행이 있는 세션은 31분 뒤에도 지우지 않는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "StopFailure",
        session_id: "s1",
        cwd: "/w",
        error: "timeout",
      },
      meta(1_000),
    );

    const result = state.sweep(1_000 + 31 * 60_000);
    expect(result).toEqual([]);
    expect(state.snapshot()).toHaveLength(1);
  });

  it("sweep: working·idle만 있는 세션은 31분 뒤 지운다(지금처럼)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(1_000),
    );

    const result = state.sweep(1_000 + 31 * 60_000);
    expect(result).toEqual([{ type: "remove", key: "s1" }]);
    expect(state.snapshot()).toEqual([]);
  });

  it("sweep: done 행이어도 마지막 이벤트 12시간 + 1ms 뒤에는 지운다(안전 상한)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      { hook_event_name: "Stop", session_id: "s1", cwd: "/w" },
      meta(1_000),
    );

    const stillThere = state.sweep(1_000 + MAX_SESSION_AGE_MS);
    expect(stillThere).toEqual([]);
    expect(state.snapshot()).toHaveLength(1);

    const result = state.sweep(1_000 + MAX_SESSION_AGE_MS + 1);
    expect(result).toEqual([{ type: "remove", key: "s1" }]);
    expect(state.snapshot()).toEqual([]);
  });

  it("폴더 이름 속 비밀값도 가려진다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: `C:/w/ghp_${"a".repeat(36)}`,
      source: "startup",
    };

    const [message] = state.apply(input, meta(100));
    const folder =
      message?.type === "upsert" ? message.agent.folder : undefined;
    expect(folder).toBeDefined();
    expect(folder).not.toContain("ghp_");
  });

  // 설계 §3.1: projectOf를 주입하면 folder는 그 값을 그대로 쓴다.
  it("projectOf를 주입하면 folder가 그 값", () => {
    const state = createOfficeState({
      branchOf: noBranch,
      projectOf: () => "my-project",
    });
    const input: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: "/w/anything",
      source: "startup",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { folder: "my-project" },
    });
  });

  // 설계 §3.1: projectOf를 안 주면(기본값) worktree 경로 규칙(①)만으로도 저장소 이름을 묶는다
  // — 파일을 읽지 않아도 ".claude/worktrees" 경로는 바로 알 수 있다.
  it("projectOf 없이도 cwd의 .claude/worktrees 경로에서 저장소 이름을 뽑는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: "/w/repo/.claude/worktrees/a",
      source: "startup",
    };

    const [message] = state.apply(input, meta(100));
    expect(message).toMatchObject({
      type: "upsert",
      agent: { folder: "repo" },
    });
  });

  // F6: 브랜치 이름도 폴더 이름과 같은 redactAndTruncate로 가리고 자른다.
  it("브랜치 이름 속 비밀값도 가려진다", () => {
    const branchOf = (): string | null => `feat/ghp_${"a".repeat(36)}`;
    const state = createOfficeState({ branchOf });
    const input: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: "/w",
      source: "startup",
    };

    const [message] = state.apply(input, meta(100));
    const branch =
      message?.type === "upsert" ? message.agent.branch : undefined;
    expect(branch).toBeDefined();
    expect(branch).not.toContain("ghp_");
  });

  // F6: 너무 긴 브랜치 이름은 폴더 이름과 같은 상한(기본 80자)으로 잘린다.
  it("너무 긴 브랜치 이름은 잘린다", () => {
    const longBranch = "b".repeat(200);
    const branchOf = (): string | null => longBranch;
    const state = createOfficeState({ branchOf });
    const input: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: "/w",
      source: "startup",
    };

    const [message] = state.apply(input, meta(100));
    const branch =
      message?.type === "upsert" ? message.agent.branch : undefined;
    expect(branch).toBeDefined();
    expect((branch ?? "").length).toBeLessThan(longBranch.length);
  });

  // F6: sessionId·agentId·agentType도 화면으로 나가기 전 길이 상한(128자)이 있다 —
  // 그러나 같은 세션·에이전트를 가리키는 key 동일성은 원래 값으로 계산하므로 깨지지 않는다.
  it("너무 긴 sessionId·agentId·agentType은 화면 표시 필드만 잘리고, key는 원래 값 그대로다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const longSessionId = "s".repeat(200);
    const longAgentId = "a".repeat(200);
    const longAgentType = "t".repeat(200);
    const input: HookInput = {
      hook_event_name: "SubagentStart",
      session_id: longSessionId,
      agent_id: longAgentId,
      agent_type: longAgentType,
      cwd: "/w",
    };

    const [message] = state.apply(input, meta(100));
    if (message?.type !== "upsert") {
      throw new Error("upsert가 아니다");
    }
    // key는 원래(안 잘린) sessionId·agentId로 계산된다.
    expect(message.agent.key).toBe(`${longSessionId}:${longAgentId}`);
    expect(message.agent.sessionId.length).toBeLessThan(longSessionId.length);
    expect(message.agent.agentId?.length ?? 0).toBeLessThan(longAgentId.length);
    expect(message.agent.agentType?.length ?? 0).toBeLessThan(
      longAgentType.length,
    );

    // 같은(원래) sessionId·agentId로 다시 이벤트를 보내면 같은 key의 행을 갱신한다
    // (화면 표시 필드를 잘라도 key 동일성은 그대로임을 재확인).
    const second: HookInput = {
      hook_event_name: "UserPromptSubmit",
      session_id: longSessionId,
      agent_id: longAgentId,
      cwd: "/w",
    };
    state.apply(second, meta(200));
    expect(state.snapshot()).toHaveLength(1);
    expect(state.snapshot()[0]?.key).toBe(`${longSessionId}:${longAgentId}`);
  });

  it("latencyMs = sentAt이 없으면 null, 있으면 receivedAt - sentAt", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const withoutSentAt: HookInput = {
      hook_event_name: "SessionStart",
      session_id: "s1",
      cwd: "/w",
      source: "startup",
    };
    const [m1] = state.apply(withoutSentAt, meta(500, null));
    expect(m1?.type === "upsert" ? m1.agent.latencyMs : undefined).toBeNull();

    const withSentAt: HookInput = {
      hook_event_name: "UserPromptSubmit",
      session_id: "s1",
      cwd: "/w",
    };
    const [m2] = state.apply(withSentAt, meta(500, 420));
    expect(m2?.type === "upsert" ? m2.agent.latencyMs : undefined).toBe(80);
  });
});

describe("createOfficeState — 순서 가드·유령 행 (설계 §3.3)", () => {
  it("가드: PermissionRequest 뒤 2초 안 같은 도구 PreToolUse는 상태를 바꾸지 않고, 그 도구의 PostToolUse가 오면 풀린다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_input: {},
      },
      meta(1_000),
    );

    const preResult = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_500),
    );
    expect(preResult).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({ status: "waiting" });

    const [postMessage] = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(4_000),
    );
    expect(postMessage).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "think" },
    });
  });

  it("가드: PERMISSION_PRE_GRACE_MS가 지나면 같은 도구 PreToolUse도 정상 처리된다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_input: {},
      },
      meta(1_000),
    );

    const [message] = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_000 + PERMISSION_PRE_GRACE_MS + 500),
    );
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "execute" },
    });
  });

  it("가드: 다른 도구 이름의 PreToolUse는 가드에 걸리지 않는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_input: {},
      },
      meta(1_000),
    );

    const [message] = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Read",
        tool_use_id: "t1",
        tool_input: { file_path: "/tmp/a.txt" },
      },
      meta(1_500),
    );
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "read" },
    });
  });

  it("가드: Notification(permission_prompt)은 도구 이름 없이 걸어, 2초 안 어떤 PreToolUse도 상태를 바꾸지 않는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "Notification",
        session_id: "s1",
        cwd: "/w",
        notification_type: "permission_prompt",
      },
      meta(1_000),
    );

    const preResult = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_500),
    );
    expect(preResult).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({ status: "waiting" });
  });

  it("sweep(now)은 grace(2초)가 지나도 기다림이 이어지는 동안은 승인 가드를 지우지 않는다(최종 리뷰 I-A1)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_input: {},
      },
      meta(100),
    );

    state.sweep(100 + PERMISSION_PRE_GRACE_MS + 1);

    // 행이 아직 waiting이니 sweep이 가드를 지우지 않아, 같은 이름 도구의 PreToolUse가
    // grace(2초) 안에 오면 여전히 막힌다 — 가드를 더 세게 쓰는 state-permission.test.ts의
    // sweep 묶음(I-A1)이 이 구분을 자세히 다룬다.
    const message = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(150),
    );
    expect(message).toEqual([]);
  });

  it("유령 서브에이전트: SubagentStop 뒤 60초 안에 오는 이벤트는 버리고, 60초+1ms 뒤 같은 key의 SubagentStart는 행을 다시 만든다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        agent_type: "general-purpose",
      },
      meta(1_000),
    );
    state.apply(
      {
        hook_event_name: "SubagentStop",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
      },
      meta(1_100),
    );

    const postResult = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(1_200),
    );
    expect(postResult).toEqual([]);
    expect(state.snapshot()).toEqual([]);

    const [message] = state.apply(
      {
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        agent_type: "general-purpose",
      },
      meta(1_100 + ENDED_MEMORY_MS + 1),
    );
    expect(message).toMatchObject({ type: "upsert", agent: { key: "s1:a1" } });
  });

  it("sweep(now)은 만료된 유령 서브에이전트 기억을 지운다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        agent_type: "general-purpose",
      },
      meta(1_000),
    );
    state.apply(
      {
        hook_event_name: "SubagentStop",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
      },
      meta(1_100),
    );

    state.sweep(1_100 + ENDED_MEMORY_MS + 1);

    // sweep이 기억을 지우지 않았다면, receivedAt=1_200은 여전히 60초 창 안이라 막혔을 것이다.
    const [message] = state.apply(
      {
        hook_event_name: "SubagentStart",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        agent_type: "general-purpose",
      },
      meta(1_200),
    );
    expect(message).toMatchObject({ type: "upsert", agent: { key: "s1:a1" } });
  });

  it("유령 세션: SessionEnd 뒤 60초 안에 오는 이벤트는 버린다(행이 생기지 않는다)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(1_000),
    );
    state.apply(
      {
        hook_event_name: "SessionEnd",
        session_id: "s1",
        cwd: "/w",
        reason: "clear",
      },
      meta(1_100),
    );

    const result = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_200),
    );
    expect(result).toEqual([]);
    expect(state.snapshot()).toEqual([]);
  });

  it("sweep(now)은 만료된 유령 세션 기억을 지운다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionEnd",
        session_id: "s1",
        cwd: "/w",
        reason: "clear",
      },
      meta(1_000),
    );

    state.sweep(1_000 + ENDED_MEMORY_MS + 1);

    // sweep이 기억을 지우지 않았다면, receivedAt=1_050은 여전히 60초 창 안이라 막혔을 것이다.
    const [message] = state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(1_050),
    );
    expect(message).toMatchObject({ type: "upsert", agent: { key: "s1" } });
  });

  it("Stop 뒤 늦게 온 PostToolUse는 done을 바꾸지 않고, 이어진 UserPromptSubmit이 working으로 바꾼다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_000),
    );
    state.apply(
      { hook_event_name: "Stop", session_id: "s1", cwd: "/w" },
      meta(1_100),
    );

    const postResult = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(1_200),
    );
    expect(postResult).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({
      status: "done",
      bubble: "다 했어요, 다음은?",
    });

    const [message] = state.apply(
      { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: "/w" },
      meta(1_300),
    );
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "think" },
    });
  });

  // 리뷰 수정 1: §3.2가 failed도 done과 같은 끝 상태로 묶으므로, Post 억제도 failed에 적용된다.
  it("StopFailure 뒤 늦게 온 PostToolUse는 failed를 바꾸지 않고, 이어진 UserPromptSubmit이 working으로 바꾼다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_000),
    );
    state.apply(
      {
        hook_event_name: "StopFailure",
        session_id: "s1",
        cwd: "/w",
        error: "timeout",
      },
      meta(1_100),
    );

    const postResult = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
      },
      meta(1_200),
    );
    expect(postResult).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({
      status: "failed",
      bubble: "막힘: timeout",
    });

    const [message] = state.apply(
      { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: "/w" },
      meta(1_300),
    );
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "think" },
    });
  });

  // 리뷰 수정 2: PermissionRequest의 tool_name이 빈 문자열이면, lastPreTool로 보정한
  // 이름을 가드에 쓴다. 보정 뒤에도 비어 있으면 이름 없는 가드(null)로 걸어, 아무
  // PreToolUse든 2초 안에는 막는다(안전한 쪽).
  it("가드: PermissionRequest의 tool_name이 비어 있으면 이름 없는 가드로 걸어 어떤 PreToolUse도 막는다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "/w",
        tool_name: "",
        tool_input: {},
      },
      meta(1_000),
    );

    const preResult = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_500),
    );
    expect(preResult).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({ status: "waiting" });
  });

  // 리뷰 수정 3: SessionStart는 사람이 다시 실행해야 오므로 "정당한 새 시작"으로 보고,
  // 끝난 세션 기억(endedSessions)을 지운 뒤 정상 처리한다(--continue/--resume이 같은
  // session_id를 다시 쓰는 경우에도 새 세션이 최대 60초 동안 안 보이는 일이 없게 한다).
  it("SessionEnd 뒤에도 같은 session_id의 SessionStart는 정상 처리된다(끝난 세션 기억을 지움)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "SessionEnd",
        session_id: "s1",
        cwd: "/w",
        reason: "clear",
      },
      meta(1_000),
    );

    const [startMessage] = state.apply(
      {
        hook_event_name: "SessionStart",
        session_id: "s1",
        cwd: "/w",
        source: "startup",
      },
      meta(2_000),
    );
    expect(startMessage).toMatchObject({
      type: "upsert",
      agent: { key: "s1", status: "idle" },
    });

    const [promptMessage] = state.apply(
      { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: "/w" },
      meta(2_100),
    );
    expect(promptMessage).toMatchObject({
      type: "upsert",
      agent: { status: "working" },
    });
  });
});
