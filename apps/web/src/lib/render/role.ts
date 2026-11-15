/**
 * 역할 — 구역 안 이름표(설계 §3.2). `agentType`을 아이콘·짧은 글자로 바꾼다.
 * 메인(`agentId === null`)은 리드, 서브는 종류별 표에서 찾고 모르면 원래 이름
 * (`:` 뒤 부분), 그마저 없으면 "서브에이전트". 순수 함수.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { RoleIcon } from "./sprites/character/role-icons.ts";

export interface Role {
  readonly icon: RoleIcon;
  readonly text: string;
}

const SUBAGENT: Role = { icon: "ring", text: "서브에이전트" };

/** 설계 §3.2 표 — key는 소문자, 플러그인 접두사(`plugin:x`)는 마지막 `:` 뒤만. */
const ROLE_TABLE: Readonly<Record<string, Role>> = {
  "general-purpose": { icon: "hammer", text: "구현" },
  reviewer: { icon: "glasses", text: "리뷰" },
  "code-reviewer": { icon: "glasses", text: "리뷰" },
  security: { icon: "shield", text: "보안" },
  explore: { icon: "compass", text: "탐색" },
  plan: { icon: "set-square", text: "설계" },
  "docs-writer": { icon: "book", text: "문서" },
};

function lastSegment(text: string): string {
  const i = text.lastIndexOf(":");
  return i === -1 ? text : text.slice(i + 1);
}

export function roleOf(view: Pick<AgentView, "agentId" | "agentType">): Role {
  if (view.agentId === null) return { icon: "crown", text: "리드" };
  const type = view.agentType;
  if (type === null) return SUBAGENT;
  const key = lastSegment(type.toLowerCase());
  const known = Object.hasOwn(ROLE_TABLE, key) ? ROLE_TABLE[key] : undefined;
  if (known !== undefined) return known;
  const original = lastSegment(type);
  return original === "" ? SUBAGENT : { icon: "ring", text: original };
}
