/**
 * 역할 — 구역 안 이름표(설계 §3.2·§4). `agentType`을 아이콘·직함으로 바꾼다.
 * 메인(`agentId === null`)은 팀장, 서브는 종류별 표에서 찾고 모르면 원래 이름
 * (`:` 뒤 부분), 그마저 없으면 "서브". 순수 함수.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { RoleIcon } from "./frame-kinds.ts";
import { ELLIPSIS, graphemesOf } from "./middle-ellipsis.ts";

export interface Role {
  readonly icon: RoleIcon;
  readonly text: string;
}

const SUBAGENT: Role = { icon: "ring", text: "서브" };

/** 설계 §4 표 — 하는 일이 아니라 직함으로. key는 소문자, 플러그인 접두사
 * (`plugin:x`)는 마지막 `:` 뒤만. */
const ROLE_TABLE: Readonly<Record<string, Role>> = {
  "general-purpose": { icon: "hammer", text: "개발자" },
  reviewer: { icon: "glasses", text: "리뷰어" },
  "code-reviewer": { icon: "glasses", text: "리뷰어" },
  security: { icon: "shield", text: "보안 담당" },
  explore: { icon: "compass", text: "조사원" },
  plan: { icon: "set-square", text: "설계자" },
  "docs-writer": { icon: "book", text: "문서 담당" },
};

function lastSegment(text: string): string {
  const i = text.lastIndexOf(":");
  return i === -1 ? text : text.slice(i + 1);
}

export function roleOf(view: Pick<AgentView, "agentId" | "agentType">): Role {
  if (view.agentId === null) return { icon: "crown", text: "팀장" };
  const type = view.agentType;
  if (type === null) return SUBAGENT;
  const key = lastSegment(type.toLowerCase());
  const known = Object.hasOwn(ROLE_TABLE, key) ? ROLE_TABLE[key] : undefined;
  if (known !== undefined) return known;
  const original = lastSegment(type);
  return original === "" ? SUBAGENT : { icon: "ring", text: original };
}

/** 역할 표 밖 이름의 44px 칸 대체 글(설계 §3.2) — 앞 6글자(글자 묶음) + `…`.
 * `overlay-label-fit.ts`의 `labelFallback !== null` 규칙이 그대로 44칸을 쓰게
 * 한다. 메인(팀장)·역할 표 안 이름·`agentType` 없음(그냥 "서브")이면 null —
 * 그 경우는 보통 칸(`LABEL_MAX_LOGICAL`) 그대로(지금 동작). */
const ROLE_LABEL_FALLBACK_CHARS = 6;

export function roleLabelFallback(
  view: Pick<AgentView, "agentId" | "agentType">,
): string | null {
  if (view.agentId === null) return null;
  const type = view.agentType;
  if (type === null) return null;
  const key = lastSegment(type.toLowerCase());
  if (Object.hasOwn(ROLE_TABLE, key)) return null;
  const original = lastSegment(type);
  if (original === "") return null;
  return (
    graphemesOf(original).slice(0, ROLE_LABEL_FALLBACK_CHARS).join("") +
    ELLIPSIS
  );
}
