/**
 * 에이전트별 최근 기록 모으기 — React 밖의 순수 모듈(화면 메모리뿐, 디스크·
 * localStorage 기록 없음). `OfficeStore`를 구독해 `agents` 배열이 바뀔 때마다
 * `recordAgents`로 key마다 보이는 말풍선 글을 최근 `HISTORY_MAX`줄까지 쌓는다.
 * 바로 앞 줄과 글·`updatedAt`이 둘 다 같으면 더하지 않는다(다시 연결해 같은 행이
 * snapshot으로 다시 와도 두 번 쌓이지 않게 — 서버는 같은 행을 같은 `updatedAt`으로
 * 다시 보낸다). 글만 같고 `updatedAt`이 다르면(같은 명령을 두 번 돌림) 두 줄로 센다.
 * 단 바로 앞 줄과 글이 같고 둘 다 기다림이면 `updatedAt`이 달라도 더하지 않는다 — 같은
 * 기다림이 이어진 것이다(질문 창 하나에 PreToolUse·PermissionRequest, 승인 창 하나에
 * PermissionRequest·Notification이 같은 글로 연달아 온다, 최종 리뷰 Ruling 6).
 * 뒤에 올 기록 창(클릭으로 열기)이 읽을 자료다.
 */

import type { AgentView, Status } from "@agent-office/shared/screen";
import { visibleBubbleText } from "../render/overlay-bubble.ts";
import type { OfficeStore } from "./office-store.ts";

export const HISTORY_MAX = 10;

export interface HistoryLine {
  readonly at: number;
  readonly status: Status;
  readonly text: string;
}

export type HistoryMap = ReadonlyMap<string, readonly HistoryLine[]>;

/** 빈 snapshot부터 시작할 때 쓰는 빈 기록. */
const EMPTY_HISTORY: HistoryMap = new Map();

/** agents의 보이는 말풍선 글을 key마다 쌓는다. 바뀐 게 없으면 `prev`를 그대로
 * 돌려준다(새 Map을 만들지 않아 구독자에게 변경을 알리지 않아도 된다). */
export function recordAgents(
  prev: HistoryMap,
  agents: readonly AgentView[],
): HistoryMap {
  const currentKeys = new Set(agents.map((a) => a.key));
  let changed = false;
  for (const key of prev.keys()) {
    if (!currentKeys.has(key)) changed = true;
  }

  const next = new Map<string, readonly HistoryLine[]>();
  for (const agent of agents) {
    const text = visibleBubbleText(agent.status, agent.bubble);
    const existing = prev.get(agent.key);
    if (text === "") {
      if (existing !== undefined) next.set(agent.key, existing);
      continue;
    }
    const last = existing !== undefined ? existing.at(-1) : undefined;
    if (
      existing !== undefined &&
      last !== undefined &&
      last.text === text &&
      (last.at === agent.updatedAt ||
        (last.status === "waiting" && agent.status === "waiting"))
    ) {
      next.set(agent.key, existing);
      continue;
    }
    const line: HistoryLine = {
      at: agent.updatedAt,
      status: agent.status,
      text,
    };
    const appended = [...(existing ?? []), line];
    const lines =
      appended.length > HISTORY_MAX
        ? appended.slice(appended.length - HISTORY_MAX)
        : appended;
    next.set(agent.key, lines);
    changed = true;
  }

  return changed ? next : prev;
}

export interface AgentHistory {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => HistoryMap;
  destroy: () => void;
}

/** `store`를 구독해 agents 배열이 바뀔 때마다 `recordAgents`를 돈다. */
export function createAgentHistory(store: OfficeStore): AgentHistory {
  const listeners = new Set<() => void>();
  let history: HistoryMap = EMPTY_HISTORY;
  let lastAgents: readonly AgentView[] | null = null;

  function sync(): void {
    const { agents } = store.getSnapshot();
    if (agents === lastAgents) return;
    lastAgents = agents;
    const next = recordAgents(history, agents);
    if (next === history) return;
    history = next;
    for (const listener of listeners) listener();
  }

  const unsubscribeStore = store.subscribe(sync);
  sync();

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function getSnapshot(): HistoryMap {
    return history;
  }

  function destroy(): void {
    unsubscribeStore();
    listeners.clear();
  }

  return { subscribe, getSnapshot, destroy };
}
