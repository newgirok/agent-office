/**
 * 메모리 상태 — 설계 §4.4 "상태 규칙".
 *
 * 세션·서브에이전트별 한 행(`AgentView`)을 메모리에만 들고(S6), hook 이벤트를 받아
 * 화면에 보낼 `ScreenMessage`(`upsert`·`remove`)로 바꾼다. 순서 뒤바뀜(Post가 Pre보다
 * 먼저 옴)과 정리(조용한 세션 치우기)도 여기서 다룬다.
 */

import {
  classifyTool,
  summarizeTool,
  type Activity,
  type AgentView,
  type HookInput,
  type ScreenMessage,
  type Status,
  type ToolInputDigest,
  type WaitingReason,
} from "@agent-office/shared";
import { redactAndTruncate } from "./redact.ts";

export const QUIET_SESSION_MS = 30 * 60_000;
export const FINISHED_TOOL_MEMORY_MS = 60_000;

export interface EventMeta {
  receivedAt: number;
  sentAt: number | null;
}

export interface OfficeState {
  apply(input: HookInput, meta: EventMeta): ScreenMessage[];
  snapshot(): AgentView[];
  sweep(now: number): ScreenMessage[];
}

const BUBBLE = {
  idle: "쉬는 중",
  think: "생각 중",
  question: "답을 기다림",
  done: "끝났어요",
} as const;

/** `cwd`의 마지막 폴더 이름. `/`·`\` 둘 다 구분자로 본다. 가린 뒤 자른다. */
function folderName(cwd: string): string {
  const segments = cwd.split(/[\\/]/).filter((segment) => segment.length > 0);
  const last = segments[segments.length - 1] ?? cwd;
  return redactAndTruncate(last);
}

function bubbleFor(text: string): string {
  return redactAndTruncate(text);
}

interface NextView {
  status: Status;
  waitingReason: WaitingReason | null;
  activity: Activity | null;
  bubbleText: string;
}

function workingOnTool(toolName: string, input: ToolInputDigest): NextView {
  return {
    status: "working",
    waitingReason: null,
    activity: classifyTool(toolName),
    bubbleText: summarizeTool(toolName, input),
  };
}

/** 도구 이름을 못 찾으면 콜론 없이 "승인 기다림"만 보여준다. */
function permissionBubbleText(toolName: string): string {
  return toolName ? `승인 기다림: ${toolName}` : "승인 기다림";
}

interface FinishedTool {
  sessionId: string;
  expiresAt: number;
}

export function createOfficeState(deps: {
  branchOf(cwd: string): string | null;
}): OfficeState {
  const rows = new Map<string, AgentView>();
  const sessionKeys = new Map<string, Set<string>>();
  const sessionLastEventAt = new Map<string, number>();
  const lastPreTool = new Map<string, string>();
  // tool_use_id -> 이 시각까지는 "이미 끝남"으로 본다(순서 뒤바뀜 대비). 세션이 없어질 때
  // (SessionEnd·30분 정리) 그 세션 몫을 바로 지우고, 그 밖에는 sweep에서 만료분을 지운다
  // — 안 그러면 서버가 켜진 동안 도구 호출 수만큼 무한히 커진다.
  const finishedTools = new Map<string, FinishedTool>();

  function trackSession(sessionId: string, key: string): void {
    let keys = sessionKeys.get(sessionId);
    if (!keys) {
      keys = new Set();
      sessionKeys.set(sessionId, keys);
    }
    keys.add(key);
  }

  function forgetKey(sessionId: string, key: string): void {
    rows.delete(key);
    lastPreTool.delete(key);
    sessionKeys.get(sessionId)?.delete(key);
  }

  function forgetFinishedToolsForSession(sessionId: string): void {
    for (const [toolUseId, record] of finishedTools) {
      if (record.sessionId === sessionId) {
        finishedTools.delete(toolUseId);
      }
    }
  }

  function upsert(
    key: string,
    sessionId: string,
    agentId: string | null,
    agentType: string | null,
    cwd: string,
    meta: EventMeta,
    next: NextView,
  ): ScreenMessage[] {
    const view: AgentView = {
      key,
      sessionId,
      agentId,
      agentType,
      folder: folderName(cwd),
      branch: deps.branchOf(cwd),
      status: next.status,
      waitingReason: next.waitingReason,
      activity: next.activity,
      bubble: bubbleFor(next.bubbleText),
      updatedAt: meta.receivedAt,
      latencyMs: meta.sentAt === null ? null : meta.receivedAt - meta.sentAt,
    };
    rows.set(key, view);
    trackSession(sessionId, key);
    return [{ type: "upsert", agent: view }];
  }

  return {
    apply(input: HookInput, meta: EventMeta): ScreenMessage[] {
      const sessionId = input.session_id;
      const agentId = input.agent_id ?? null;
      const key = agentId === null ? sessionId : `${sessionId}:${agentId}`;
      const existing = rows.get(key);
      const agentType =
        agentId === null
          ? null
          : (input.agent_type ?? existing?.agentType ?? null);

      sessionLastEventAt.set(sessionId, meta.receivedAt);

      switch (input.hook_event_name) {
        case "SessionStart":
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "idle",
            waitingReason: null,
            activity: null,
            bubbleText: BUBBLE.idle,
          });

        case "UserPromptSubmit":
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "working",
            waitingReason: null,
            activity: "think",
            bubbleText: BUBBLE.think,
          });

        case "PreToolUse": {
          const finished = finishedTools.get(input.tool_use_id);
          if (finished !== undefined) {
            if (meta.receivedAt < finished.expiresAt) {
              return [];
            }
            finishedTools.delete(input.tool_use_id);
          }

          lastPreTool.set(key, input.tool_name);

          const next: NextView =
            input.tool_name === "AskUserQuestion"
              ? {
                  status: "waiting",
                  waitingReason: "question",
                  activity: null,
                  bubbleText: BUBBLE.question,
                }
              : workingOnTool(input.tool_name, input.tool_input);

          return upsert(
            key,
            sessionId,
            agentId,
            agentType,
            input.cwd,
            meta,
            next,
          );
        }

        case "PostToolUse":
        case "PostToolUseFailure":
          finishedTools.set(input.tool_use_id, {
            sessionId,
            expiresAt: meta.receivedAt + FINISHED_TOOL_MEMORY_MS,
          });
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "working",
            waitingReason: null,
            activity: "think",
            bubbleText: BUBBLE.think,
          });

        case "PermissionRequest": {
          const toolName = input.tool_name || lastPreTool.get(key) || "";
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "waiting",
            waitingReason: "permission",
            activity: null,
            bubbleText: permissionBubbleText(toolName),
          });
        }

        case "Notification": {
          switch (input.notification_type) {
            case "permission_prompt": {
              const toolName = lastPreTool.get(key) ?? "";
              return upsert(
                key,
                sessionId,
                agentId,
                agentType,
                input.cwd,
                meta,
                {
                  status: "waiting",
                  waitingReason: "permission",
                  activity: null,
                  bubbleText: permissionBubbleText(toolName),
                },
              );
            }

            case "agent_needs_input":
            case "elicitation_dialog":
            case "elicitation_url_dialog":
              return upsert(
                key,
                sessionId,
                agentId,
                agentType,
                input.cwd,
                meta,
                {
                  status: "waiting",
                  waitingReason: "question",
                  activity: null,
                  bubbleText: BUBBLE.question,
                },
              );

            case "idle_prompt":
              return upsert(
                key,
                sessionId,
                agentId,
                agentType,
                input.cwd,
                meta,
                {
                  status: "idle",
                  waitingReason: null,
                  activity: null,
                  bubbleText: BUBBLE.idle,
                },
              );

            default:
              return [];
          }
        }

        case "Stop":
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "done",
            waitingReason: null,
            activity: null,
            bubbleText: BUBBLE.done,
          });

        case "StopFailure":
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "failed",
            waitingReason: null,
            activity: null,
            bubbleText: `막힘: ${input.error}`,
          });

        case "SubagentStart":
          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "idle",
            waitingReason: null,
            activity: null,
            bubbleText: BUBBLE.idle,
          });

        case "SubagentStop": {
          if (!rows.has(key)) {
            return [];
          }
          forgetKey(sessionId, key);
          return [{ type: "remove", key }];
        }

        case "SessionEnd": {
          const keys = sessionKeys.get(sessionId);
          sessionKeys.delete(sessionId);
          sessionLastEventAt.delete(sessionId);
          forgetFinishedToolsForSession(sessionId);
          if (!keys || keys.size === 0) {
            return [];
          }
          const messages: ScreenMessage[] = [];
          for (const k of keys) {
            rows.delete(k);
            lastPreTool.delete(k);
            messages.push({ type: "remove", key: k });
          }
          return messages;
        }
      }
    },

    snapshot(): AgentView[] {
      return [...rows.values()];
    },

    sweep(now: number): ScreenMessage[] {
      // 만료된(60초 지난) "끝난 도구" 기억은 세션이 조용한지와 상관없이 늘 지운다 —
      // 안 그러면 서버가 켜진 동안 도구 호출 수만큼 무한히 쌓인다.
      for (const [toolUseId, record] of finishedTools) {
        if (now >= record.expiresAt) {
          finishedTools.delete(toolUseId);
        }
      }

      const messages: ScreenMessage[] = [];
      for (const [sessionId, lastAt] of sessionLastEventAt) {
        if (now - lastAt <= QUIET_SESSION_MS) {
          continue;
        }
        const keys = sessionKeys.get(sessionId);
        if (keys) {
          for (const k of keys) {
            rows.delete(k);
            lastPreTool.delete(k);
            messages.push({ type: "remove", key: k });
          }
          sessionKeys.delete(sessionId);
        }
        sessionLastEventAt.delete(sessionId);
        forgetFinishedToolsForSession(sessionId);
      }
      return messages;
    },
  };
}
