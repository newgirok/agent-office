/**
 * 메모리 상태 — 설계 §4.4 "상태 규칙".
 *
 * 세션·서브에이전트별 한 행(`AgentView`)을 메모리에만 들고(S6), hook 이벤트를 받아
 * 화면에 보낼 `ScreenMessage`(`upsert`·`remove`)로 바꾼다. 순서 뒤바뀜(Post가 Pre보다
 * 먼저 옴)과 정리(조용한 세션 치우기)도 여기서 다룬다.
 */

import {
  classifyTool,
  HOOK_ID_MAX,
  summarizeTool,
  type Activity,
  type AgentView,
  type HookInput,
  type ScreenMessage,
  type Status,
  type ToolInputDigest,
  type WaitingReason,
} from "@agent-office/shared";
import { BUBBLE_MAX, redactAndTruncate } from "./redact.ts";
import { projectNameOf } from "./project-name.ts";

export const QUIET_SESSION_MS = 30 * 60_000;
export const FINISHED_TOOL_MEMORY_MS = 60_000;
export const MAX_SESSION_AGE_MS = 12 * 60 * 60_000;
/** 설계 §3.3-1: 승인 창(PermissionRequest·Notification(permission_prompt))이 도구 시작보다
 * 먼저 왔을 때, 그 직후 오는 PreToolUse가 상태를 덮어쓰지 못하게 거는 순서 가드의 폭. */
export const PERMISSION_PRE_GRACE_MS = 2_000;
/** 설계 §3.3-2·3: SubagentStop·SessionEnd로 지운 key·세션에 그 뒤 늦게 온 이벤트가 행을
 * 다시 만들지 못하게 막는 기억 기간. */
export const ENDED_MEMORY_MS = 60_000;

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
  think: "",
  question: "답을 기다림",
  done: "다 했어요, 다음은?",
  planApproval: "계획 승인 기다림",
} as const;

/** F6: 화면 표시 필드(sessionId·agentId·agentType)에 쓰는 길이 상한 — 계약(shared)의
 * session_id·agent_id 상한(`HOOK_ID_MAX`, 설계 §2.4)과 같은 값. */
const ID_MAX = HOOK_ID_MAX;

/**
 * F6: null이 아닌 화면 표시 필드만 가린 뒤 자른다(`null`은 그대로 둔다). 호출하는 쪽이
 * 상한을 직접 밝힌다 — 기본값을 두면 브랜치(폴더 이름과 같은 상한)와 agentId·agentType
 * (`ID_MAX`) 중 어느 쪽인지 호출부에서 놓치기 쉽다.
 */
function redactField(value: string | null, max: number): string | null {
  return value === null ? null : redactAndTruncate(value, max);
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

/** 설계 §3.3-1: `toolName`이 `null`이면(Notification(permission_prompt)처럼 도구 이름을
 * 모를 때) 도구 이름과 상관없이 어떤 PreToolUse도 가드에 걸린다. */
interface PendingPermission {
  toolName: string | null;
  at: number;
}

export function createOfficeState(deps: {
  branchOf(cwd: string): string | null;
  /**
   * §3.1: `cwd`의 프로젝트 이름. 안 주면(기존 테스트가 그대로 돌도록) 파일을 안 읽는
   * `projectNameOf(cwd, () => null)`를 쓴다 — ②(저장소 `.git` 찾기) 없이 ①·③만 본다.
   */
  projectOf?: (cwd: string) => string;
}): OfficeState {
  const projectOf =
    deps.projectOf ?? ((cwd: string) => projectNameOf(cwd, () => null));
  const rows = new Map<string, AgentView>();
  const sessionKeys = new Map<string, Set<string>>();
  const sessionLastEventAt = new Map<string, number>();
  const lastPreTool = new Map<string, string>();
  // tool_use_id -> 이 시각까지는 "이미 끝남"으로 본다(순서 뒤바뀜 대비). 세션이 없어질 때
  // (SessionEnd·30분 정리) 그 세션 몫을 바로 지우고, 그 밖에는 sweep에서 만료분을 지운다
  // — 안 그러면 서버가 켜진 동안 도구 호출 수만큼 무한히 커진다.
  const finishedTools = new Map<string, FinishedTool>();
  // 설계 §3.3-1: key -> 승인 창이 걸어 둔 가드. sweep에서 만료분을 지운다.
  const pendingPermission = new Map<string, PendingPermission>();
  // 설계 §3.3-2: SubagentStop으로 지운 key -> 이 시각까지는 "끝남"으로 본다.
  const endedKeys = new Map<string, number>();
  // 설계 §3.3-3: SessionEnd로 지운 sessionId -> 이 시각까지는 "끝남"으로 본다.
  const endedSessions = new Map<string, number>();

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
    pendingPermission.delete(key);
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
      // F6: key·내부 맵(rows·sessionKeys 등)은 모두 원래 값으로 계산하고, 여기
      // 화면 표시 필드만 가리고·자른다 — key 동일성(같은 세션·에이전트가 같은 key)이
      // 깨지지 않는다.
      sessionId: redactAndTruncate(sessionId, ID_MAX),
      agentId: redactField(agentId, ID_MAX),
      agentType: redactField(agentType, ID_MAX),
      folder: projectOf(cwd),
      // 브랜치 이름은 폴더 이름과 같은 상한(기본값 `BUBBLE_MAX`)으로 가린 뒤 자른다.
      branch: redactField(deps.branchOf(cwd), BUBBLE_MAX),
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

      // 리뷰 수정 3: SessionStart는 사람이 다시 실행해야 오므로(수십 ms 안에 오는
      // 늦은 이벤트와 다름) "정당한 새 시작"으로 본다 — session_id가 재사용되는
      // --continue/--resume 흐름에서도 새 세션이 끝난 세션 기억 때문에 최대 60초
      // 동안 안 보이는 일이 없게, 끝난 세션 기억을 지우고 정상 처리한다.
      if (input.hook_event_name === "SessionStart") {
        endedSessions.delete(sessionId);
      }

      // 설계 §3.3-2·3: 끝난 세션·key로 늦게 온 이벤트는 행을 다시 만들지 않고 버린다.
      const endedSessionUntil = endedSessions.get(sessionId);
      if (
        endedSessionUntil !== undefined &&
        meta.receivedAt < endedSessionUntil
      ) {
        return [];
      }
      const endedKeyUntil = endedKeys.get(key);
      if (endedKeyUntil !== undefined && meta.receivedAt < endedKeyUntil) {
        return [];
      }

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
          // 설계 §3.3-1: 새 차례가 시작됐으니 이전 승인 가드는 더 의미가 없다.
          pendingPermission.delete(key);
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

          // 설계 §3.3-1: 승인 창이 건 가드 안이고(2초 안) 도구 이름이 같거나(가드가 도구
          // 이름을 모르면 어떤 도구든) 맞으면, 상태는 그대로 두고 lastPreTool만 갱신한다.
          const guard = pendingPermission.get(key);
          if (
            guard !== undefined &&
            meta.receivedAt - guard.at < PERMISSION_PRE_GRACE_MS &&
            (guard.toolName === null || guard.toolName === input.tool_name)
          ) {
            return [];
          }

          const next: NextView =
            input.tool_name === "AskUserQuestion"
              ? {
                  status: "waiting",
                  waitingReason: "question",
                  activity: null,
                  bubbleText: BUBBLE.question,
                }
              : workingOnTool(input.tool_name, input.tool_input);

          // 최종 리뷰 I-A1: 이 PreToolUse가 가드를 통과했고(grace 밖이거나 다른 이름) 행이
          // 실제로 기다림을 벗어나면(working으로 바뀜) 가드도 같이 지운다 — 안 그러면 승인
          // 거절(Post 없음) 뒤 남은 가드가 다음에 오는 무관한 도구의 Post를 계속 삼킨다.
          // AskUserQuestion처럼 행이 여전히 기다림이면(reason만 바뀜) 가드를 그대로 둔다 —
          // sweep도 기다림인 동안은 지우지 않는다(아래).
          if (guard !== undefined && next.status !== "waiting") {
            pendingPermission.delete(key);
          }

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
        case "PostToolUseFailure": {
          finishedTools.set(input.tool_use_id, {
            sessionId,
            expiresAt: meta.receivedAt + FINISHED_TOOL_MEMORY_MS,
          });

          // 설계 §2.2: 가드가 다른 도구 이름으로 걸려 있으면(병렬로 부른 다른 도구) 이
          // Post는 "끝남" 기억만 남기고 상태·말풍선을 바꾸지 않는다 — tool_use_id가 없어
          // 가드와 짝지을 수 없으니, 기다림이 실제로 안 끝났는데 지워지는 쪽보다 안전하다.
          const guard = pendingPermission.get(key);
          if (
            guard !== undefined &&
            guard.toolName !== null &&
            guard.toolName !== input.tool_name
          ) {
            return [];
          }

          // 설계 §3.3-1: 이 도구의 Post(승인됨·거절됨)가 왔으니 가드를 푼다.
          if (guard !== undefined) {
            pendingPermission.delete(key);
          }

          // 설계 §3.3-4·§3.2: Stop·StopFailure 뒤 늦게 온 Post는 "끝남" 기억만 남기고
          // 상태를 바꾸지 않는다 — done·failed 둘 다 사용자가 봐야 하는 끝 상태이고,
          // 새 차례는 항상 UserPromptSubmit으로 시작하므로 안전하다.
          const currentStatus = rows.get(key)?.status;
          if (currentStatus === "done" || currentStatus === "failed") {
            return [];
          }

          return upsert(key, sessionId, agentId, agentType, input.cwd, meta, {
            status: "working",
            waitingReason: null,
            activity: "think",
            bubbleText: BUBBLE.think,
          });
        }

        case "PermissionRequest": {
          const toolName = input.tool_name || lastPreTool.get(key) || "";
          // 설계 §3.3-1: 이 승인 창은 보정된 도구 이름으로 가드를 건다. 보정 뒤에도
          // 이름이 없으면(빈 문자열) 이름 없는 가드(null — 어떤 PreToolUse든 막음)로
          // 거는 쪽이 안전하다.
          pendingPermission.set(key, {
            toolName: toolName || null,
            at: meta.receivedAt,
          });
          // 설계 §2.1: 보정한 도구 이름이 AskUserQuestion이면 PreToolUse의 질문 갈래와
          // 같은 NextView(질문 말풍선) — 승인 기다림 말풍선이 아니다.
          const next: NextView =
            toolName === "AskUserQuestion"
              ? {
                  status: "waiting",
                  waitingReason: "question",
                  activity: null,
                  bubbleText: BUBBLE.question,
                }
              : {
                  status: "waiting",
                  waitingReason: "permission",
                  activity: null,
                  bubbleText:
                    toolName === "ExitPlanMode"
                      ? BUBBLE.planApproval
                      : permissionBubbleText(toolName),
                };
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

        case "Notification": {
          switch (input.notification_type) {
            case "permission_prompt": {
              const toolName = lastPreTool.get(key) ?? "";
              // 컨트롤러 결정: 이 알림에는 tool_name이 없으니 가드를 도구 이름 없이
              // 건다(toolName: null) — 2초 안에 오는 어떤 PreToolUse도 막는다.
              pendingPermission.set(key, {
                toolName: null,
                at: meta.receivedAt,
              });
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

            case "idle_prompt": {
              // §3.1: "응답을 끝낸 지 60초, 그동안 입력 없음" = 끝남. 이미 done·failed면
              // 그대로 두고(사용자가 봐야 하는 끝 상태를 덮어쓰지 않음), 그 밖(idle·working·
              // waiting 등 Esc로 끊긴 경우 포함)이면 done으로 바꾼다.
              const current = rows.get(key);
              if (current?.status === "done" || current?.status === "failed") {
                return [];
              }
              return upsert(
                key,
                sessionId,
                agentId,
                agentType,
                input.cwd,
                meta,
                {
                  status: "done",
                  waitingReason: null,
                  activity: null,
                  bubbleText: BUBBLE.done,
                },
              );
            }

            default:
              return [];
          }
        }

        case "Stop":
          // 설계 §3.3-1: 차례가 끝났으니 이전 승인 가드는 더 의미가 없다.
          pendingPermission.delete(key);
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
          // 설계 §2.3: 행이 없어도(이벤트 하나 없이 끝난 서브에이전트 등) "끝남"을
          // 기억해, 그 뒤 늦게 온 이벤트가 행을 새로 만들지 못하게 막는다. agent_id가
          // 없으면 key가 세션 자신(메인 행)이라, 기억하면 메인 세션 이벤트를 최대 60초
          // 숨기게 된다 — 진짜 서브에이전트 key(agent_id 있음)일 때만 기억한다
          // (최종 리뷰 M1 / security L1).
          if (agentId !== null) {
            endedKeys.set(key, meta.receivedAt + ENDED_MEMORY_MS);
          }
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
          // 설계 §3.3-3: 지운 세션으로 늦게 온 이벤트가 행을 다시 만들지 못하게 기억한다.
          endedSessions.set(sessionId, meta.receivedAt + ENDED_MEMORY_MS);
          if (!keys || keys.size === 0) {
            return [];
          }
          const messages: ScreenMessage[] = [];
          for (const k of keys) {
            rows.delete(k);
            lastPreTool.delete(k);
            pendingPermission.delete(k);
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

      // 설계 §3.3: 만료된 승인 가드·유령 key·유령 세션 기억도 지운다 — 안 그러면
      // 서버가 켜진 동안 무한히 커진다. 단, 최종 리뷰 I-A1: grace(2초)가 지났어도 그
      // key 행이 아직 waiting이면 가드를 남긴다 — 승인 기다림은 사용자가 답할 때까지
      // (수십 초~수 분) 이어지므로, 60초 sweep 주기로 가드를 지우면 §2.2가 막으려던
      // "병렬 도구의 늦은 Post가 기다림을 지우는" 문제가 그대로 돌아온다. 행이 기다림을
      // 벗어나는 길(PreToolUse 통과·Stop·UserPromptSubmit·SessionEnd·같은 이름 Post)은
      // 모두 가드를 직접 지우므로, 여기 남는 건 "아직 진짜로 기다리는 중"뿐이다.
      for (const [key, guard] of pendingPermission) {
        if (
          now - guard.at >= PERMISSION_PRE_GRACE_MS &&
          rows.get(key)?.status !== "waiting"
        ) {
          pendingPermission.delete(key);
        }
      }
      for (const [key, expiresAt] of endedKeys) {
        if (now >= expiresAt) {
          endedKeys.delete(key);
        }
      }
      for (const [id, expiresAt] of endedSessions) {
        if (now >= expiresAt) {
          endedSessions.delete(id);
        }
      }

      const messages: ScreenMessage[] = [];
      for (const [sessionId, lastAt] of sessionLastEventAt) {
        const keys = sessionKeys.get(sessionId);
        // §3.2: 세션의 행 가운데 하나라도 waiting·done·failed(사용자가 봐야 하는 끝
        // 상태)이면 조용한 세션 정리에서 빼고, 터미널을 그냥 닫은 경우를 위한 안전
        // 상한(12시간)만 적용한다. working·idle만 있으면 지금처럼 30분.
        const hasEndedRow =
          keys !== undefined &&
          [...keys].some((k) => {
            const status = rows.get(k)?.status;
            return (
              status === "waiting" || status === "done" || status === "failed"
            );
          });
        const limit = hasEndedRow ? MAX_SESSION_AGE_MS : QUIET_SESSION_MS;
        if (now - lastAt <= limit) {
          continue;
        }
        if (keys) {
          for (const k of keys) {
            rows.delete(k);
            lastPreTool.delete(k);
            pendingPermission.delete(k);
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
