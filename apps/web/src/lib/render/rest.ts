/**
 * 쉬기 판단 — 설계 §3.7. 메인이 `done`·`idle`로 조용해지고 10분 지나면
 * 쉬려 한다(`wantsRest`). 쉼 칸(소파 2 + 카운터 2) 배정은 `createRestSlots`가
 * 순수하게 맞춘다 — `sync`에 없는 key의 칸을 놓고, 칸 없는 key에 순서대로
 * 가장 낮은 빈 칸을 준다. 자리·자세 적용은 `character-machine.ts`·
 * `director.ts`가 한다. 순수 함수.
 */

import type { AgentView } from "@agent-office/shared/screen";

/** 메인이 `done`·`idle`로 조용한 뒤 쉬러 가기까지(설계 §3.7, 10분). */
export const REST_AFTER_MS = 600_000;

/**
 * 메인(`agentId === null`)이고 `done`·`idle`이고 `wallNow − updatedAt`이
 * `REST_AFTER_MS` 이상이면 쉬려 한다. `updatedAt`이 `wallNow`보다 미래
 * (시계 조정)면 차이가 음수가 되어 저절로 false다(Review Focus 4).
 */
export function wantsRest(view: AgentView, wallNow: number): boolean {
  if (view.agentId !== null) return false;
  if (view.status !== "done" && view.status !== "idle") return false;
  return wallNow - view.updatedAt >= REST_AFTER_MS;
}

export interface RestSlots {
  /**
   * 목록에 없는 key의 칸을 놓고, 칸 없는 key에 목록 순서대로 가장 낮은 빈
   * 칸을 준다(다 차면 그 key는 칸을 못 받는다). 이미 칸을 받은 key는
   * `wanting` 안에서 순서가 바뀌어도 칸을 유지한다.
   */
  sync(wanting: readonly string[]): void;
  slotOf(key: string): number | null;
  release(key: string): void;
}

export function createRestSlots(count: number): RestSlots {
  const occupant = new Array<string | null>(count).fill(null);
  const slotByKey = new Map<string, number>();

  function releaseSlot(key: string): void {
    const slot = slotByKey.get(key);
    if (slot === undefined) return;
    slotByKey.delete(key);
    occupant[slot] = null;
  }

  function firstFree(): number {
    return occupant.findIndex((key) => key === null);
  }

  return {
    sync(wanting) {
      const wantingSet = new Set(wanting);
      for (const key of [...slotByKey.keys()]) {
        if (!wantingSet.has(key)) releaseSlot(key);
      }
      for (const key of wanting) {
        if (slotByKey.has(key)) continue;
        const slot = firstFree();
        if (slot === -1) continue;
        occupant[slot] = key;
        slotByKey.set(key, slot);
      }
    },
    slotOf(key) {
      return slotByKey.get(key) ?? null;
    },
    release: releaseSlot,
  };
}
