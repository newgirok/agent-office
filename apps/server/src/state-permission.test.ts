// Task A1(7단계): 질문 창 말풍선·병렬 도구가 승인 기다림 안 지움·행 없는 SubagentStop도
// 끝남 기억. state.test.ts가 이미 250줄을 넘어 새 테스트는 여기로 나눈다(기존 관행).
import { describe, expect, it } from "vitest";
import type { HookInput } from "@agent-office/shared";
import { createOfficeState, type EventMeta } from "./state.ts";

const noBranch = (): string | null => null;

function meta(receivedAt: number, sentAt: number | null = null): EventMeta {
  return { receivedAt, sentAt };
}

describe("createOfficeState — 질문 창은 질문으로(설계 §2.1)", () => {
  it("PermissionRequest(AskUserQuestion) → waiting/question, 말풍선 답을 기다림(승인 기다림 아님)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    const input: HookInput = {
      hook_event_name: "PermissionRequest",
      session_id: "s1",
      cwd: "/w",
      tool_name: "AskUserQuestion",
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
});

describe("createOfficeState — 병렬 도구가 승인 기다림을 안 지움(설계 §2.2)", () => {
  it("다른 이름 도구의 PostToolUse는 기다림을 지우지 않고, 같은 이름 도구의 PostToolUse는 지운다", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "id1",
        tool_input: {},
      },
      meta(100),
    );
    state.apply(
      {
        hook_event_name: "PermissionRequest",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_input: {},
      },
      meta(200),
    );

    // 병렬로 부른 다른 도구(Read, id2)의 Post — 메시지 없음, 기다림은 그대로.
    const otherPostResult = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Read",
        tool_use_id: "id2",
      },
      meta(300),
    );
    expect(otherPostResult).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({
      status: "waiting",
      waitingReason: "permission",
      bubble: "승인 기다림: Bash",
    });

    // id2는 "끝남"으로 기억돼, 늦게 오는 같은 id의 PreToolUse가 행을 working으로 안 바꾼다.
    const laterPre = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Read",
        tool_use_id: "id2",
        tool_input: {},
      },
      meta(301),
    );
    expect(laterPre).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({ status: "waiting" });

    // 가드가 건 도구(Bash, id1)의 Post가 와야 기다림이 풀린다.
    const [samePost] = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Bash",
        tool_use_id: "id1",
      },
      meta(400),
    );
    expect(samePost).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "think" },
    });
  });

  it("PostToolUseFailure도 다른 이름 도구면 기다림을 지우지 않는다", () => {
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

    const result = state.apply(
      {
        hook_event_name: "PostToolUseFailure",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Read",
        tool_use_id: "id2",
      },
      meta(200),
    );
    expect(result).toEqual([]);
    expect(state.snapshot()[0]).toMatchObject({
      status: "waiting",
      waitingReason: "permission",
    });
  });

  it.each(["Stop", "UserPromptSubmit", "SessionEnd"] as const)(
    "%s가 오면 승인 기다림이 풀린다(기존 동작)",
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

      const input: HookInput =
        eventName === "SessionEnd"
          ? {
              hook_event_name: "SessionEnd",
              session_id: "s1",
              cwd: "/w",
              reason: "other",
            }
          : {
              hook_event_name: eventName,
              session_id: "s1",
              cwd: "/w",
            };
      state.apply(input, meta(200));

      // 가드가 풀렸는지는 그다음 다른 이름 도구의 PreToolUse가 안 막히는 것으로 확인한다
      // (SessionEnd는 행도 지우므로 새 SessionStart로 다시 확인).
      if (eventName === "SessionEnd") {
        state.apply(
          {
            hook_event_name: "SessionStart",
            session_id: "s1",
            cwd: "/w",
            source: "startup",
          },
          meta(250),
        );
      }
      const [message] = state.apply(
        {
          hook_event_name: "PreToolUse",
          session_id: "s1",
          cwd: "/w",
          tool_name: "Bash",
          tool_use_id: "id1",
          tool_input: {},
        },
        meta(300),
      );
      expect(message).toMatchObject({
        type: "upsert",
        agent: { status: "working", activity: "execute" },
      });
    },
  );

  it("가드 도구 이름이 null(Notification 승인 계열)이면 다른 이름 Post도 기다림을 푼다(기존 동작)", () => {
    const state = createOfficeState({ branchOf: noBranch });
    state.apply(
      {
        hook_event_name: "Notification",
        session_id: "s1",
        cwd: "/w",
        notification_type: "permission_prompt",
      },
      meta(100),
    );

    const [message] = state.apply(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: "/w",
        tool_name: "Read",
        tool_use_id: "id1",
      },
      meta(200),
    );
    expect(message).toMatchObject({
      type: "upsert",
      agent: { status: "working", activity: "think" },
    });
  });
});

describe("createOfficeState — 행 없는 SubagentStop도 끝남을 기억(설계 §2.3)", () => {
  it("행 없는 key의 SubagentStop → 메시지 없음, 그 뒤 같은 key의 PreToolUse도 메시지 없음(행을 새로 안 만듦)", () => {
    const state = createOfficeState({ branchOf: noBranch });

    const stopResult = state.apply(
      {
        hook_event_name: "SubagentStop",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
      },
      meta(1_000),
    );
    expect(stopResult).toEqual([]);
    expect(state.snapshot()).toEqual([]);

    const preResult = state.apply(
      {
        hook_event_name: "PreToolUse",
        session_id: "s1",
        cwd: "/w",
        agent_id: "a1",
        tool_name: "Bash",
        tool_use_id: "t1",
        tool_input: {},
      },
      meta(1_001),
    );
    expect(preResult).toEqual([]);
    expect(state.snapshot()).toEqual([]);
  });
});
