/**
 * 데모 스토어 — 설계 §6 "데모 모드". 서버 없이 사무실의 모든 모습을 보여 주는
 * `OfficeStore` 흉내. **개발 서버에서만** 쓴다 — `app.tsx`가
 * `import.meta.env.DEV`일 때만 동적 `import()`로 이 모듈을 불러
 * 프로덕션 번들에는 들어가지 않는다.
 *
 * - `"all"`: `demo-all.ts`의 `demoAll(now)` 스냅샷을 고정해 보여 준다(팀
 *   구역 넷 + 숨은 팀 둘).
 * - `"cycle"`: `demo-cycle.ts`의 `demoCycleAt(index, now)`를 `periodMs`
 *   (기본 8000ms)마다 다음 index로 민다. 걷기 1.5배(`WALK_TILES_PER_SEC`
 *   4.5)로도 가장 먼 활동 칸까지 왕복 약 6.7초 + 최소 표시 600ms가 들어갈
 *   만큼의 값이다.
 * - `now`(기본 `Date.now`)를 옵션으로 받아 매번 다시 읽는다 — 그래야
 *   `updatedAt`이 쉬기 판단(`rest.ts`)이 보는 벽시계와 맞는다(Review
 *   Focus 4). 테스트는 가짜 `now`를 넣어 결정적으로 확인한다.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { OfficeSnapshot, OfficeStore } from "./office-store.ts";
import { demoAll } from "./demo-all.ts";
import { DEMO_CYCLE_LENGTH, demoCycleAt } from "./demo-cycle.ts";

const DEFAULT_PERIOD_MS = 8000;

function defaultSchedule(fn: () => void, ms: number): () => void {
  const id = setTimeout(fn, ms);
  return () => {
    clearTimeout(id);
  };
}

export function createDemoStore(
  mode: "all" | "cycle",
  options?: {
    schedule?: (fn: () => void, ms: number) => () => void;
    periodMs?: number;
    now?: () => number;
  },
): OfficeStore {
  const schedule = options?.schedule ?? defaultSchedule;
  const periodMs = options?.periodMs ?? DEFAULT_PERIOD_MS;
  const now = options?.now ?? Date.now;
  const listeners = new Set<() => void>();

  let index = 0;
  function cycleAgents(): readonly AgentView[] {
    return demoCycleAt(index, now());
  }

  let snapshot: OfficeSnapshot = {
    connection: "open",
    agents: mode === "all" ? demoAll(now()) : cycleAgents(),
  };
  // 구독자가 있는 동안만 돈다 — 없으면 걸지 않고, 마지막 구독 해제 때 취소해
  // 좀비 타이머가 쌓이지 않게 한다(아래 `subscribe`).
  let cancelScheduled: (() => void) | null = null;

  function scheduleNext(): void {
    cancelScheduled = schedule(tick, periodMs);
  }

  function tick(): void {
    index = (index + 1) % DEMO_CYCLE_LENGTH;
    snapshot = { connection: "open", agents: cycleAgents() };
    for (const listener of listeners) {
      listener();
    }
    scheduleNext();
  }

  return {
    subscribe: (listener) => {
      const hadNoListeners = listeners.size === 0;
      listeners.add(listener);
      if (mode === "cycle" && hadNoListeners) {
        scheduleNext();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && cancelScheduled !== null) {
          cancelScheduled();
          cancelScheduled = null;
        }
      };
    },
    getSnapshot: () => snapshot,
  };
}
