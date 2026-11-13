/**
 * 데모 스토어 — 설계 §9 "데모 모드". 서버 없이 사무실의 모든 모습을 보여 주는
 * `OfficeStore` 흉내. **개발 서버에서만** 쓴다 — `app.tsx`가
 * `import.meta.env.DEV`일 때만 동적 `import()`로 이 모듈을 불러
 * 프로덕션 번들에는 들어가지 않는다.
 *
 * - `DEMO_ALL`: 메인 6명(책상: waiting·done·failed·working/edit·read·execute)과
 *   서브 5명(구역: search·fetch·delete·send·delegate)을 한 화면에 고정한다.
 *   서브 5명은 메인 하나가 맡긴 것처럼 그 메인의 `sessionId`·`folder`를 쓰되
 *   `agentId`·`agentType`은 서로 다르다(이름표에 `agentType`이 보인다).
 * - `DEMO_CYCLE`: 메인 하나(같은 `key`)가 설계 §5.1 표의 (상태, 활동) 14가지를
 *   표 순서대로 거쳐 간다 — 같은 캐릭터가 자세를 바꾸는 모습을 보이려고.
 * - `createDemoStore`: `"all"`은 고정 스냅샷, `"cycle"`은 `periodMs`(기본
 *   6000ms)마다 다음 상태로 바뀐다. 첫 상태는 생성 즉시 스냅샷에 있다. 기본값이
 *   6초인 이유: 책상 ↔ 창가·자료실·우편함 등은 걸어가야 하고(초당 3타일 —
 *   사무실 폭 기준 1~2초), 도착 뒤 최소 표시 600ms가 더 필요하다 — 3초면
 *   구역 활동이 도착 전에 다음 상태로 넘어가 화면에 안 보일 수 있다.
 *
 * 표가 길어 각 줄을 `[key, sessionId, agentId, agentType, folder, status,
 * waitingReason, activity, bubble]` 자리값 배열로 두고(아래 `// prettier-ignore`),
 * `fromAllSpec`·`fromCycleSpec`으로 `AgentView`를 만든다.
 */

import type {
  Activity,
  AgentView,
  Status,
  WaitingReason,
} from "@agent-office/shared/screen";
import type { OfficeSnapshot, OfficeStore } from "./office-store.ts";

const DELEGATE_SESSION_ID = "demo-session-edit";
const DELEGATE_FOLDER = "billing-api";

type AllSpec = readonly [
  key: string,
  sessionId: string,
  agentId: string | null,
  agentType: string | null,
  folder: string,
  status: Status,
  waitingReason: WaitingReason | null,
  activity: Activity | null,
  bubble: string,
];

function fromAllSpec(spec: AllSpec): AgentView {
  const [
    key,
    sessionId,
    agentId,
    agentType,
    folder,
    status,
    waitingReason,
    activity,
    bubble,
  ] = spec;
  return {
    key,
    sessionId,
    agentId,
    agentType,
    folder,
    branch: null,
    status,
    waitingReason,
    activity,
    bubble,
    updatedAt: 0,
    latencyMs: null,
  };
}

// prettier-ignore
const ALL_SPECS: readonly AllSpec[] = [
  // 메인 6명 — 책상.
  ["demo-main-waiting", "demo-session-waiting", null, null, "invoice-api", "waiting", "permission", null, "승인 기다림: Bash 실행"],
  ["demo-main-done", "demo-session-done", null, null, "status-page", "done", null, null, "끝났어요"],
  ["demo-main-failed", "demo-session-failed", null, null, "image-pipeline", "failed", null, null, ""],
  ["demo-main-edit", DELEGATE_SESSION_ID, null, null, DELEGATE_FOLDER, "working", null, "edit", "relay.ts 고치는 중"],
  ["demo-main-read", "demo-session-read", null, null, "crm-sync", "working", null, "read", "auth.ts 읽는 중"],
  ["demo-main-execute", "demo-session-execute", null, null, "notes-app", "working", null, "execute", "pnpm test 실행 중"],
  // 서브 5명 — 구역. `demo-main-edit`이 맡긴 것처럼 같은 sessionId·folder.
  ["demo-sub-search", DELEGATE_SESSION_ID, "demo-agent-1", "explore", DELEGATE_FOLDER, "working", null, "search", `"useSession" 찾는 중`],
  ["demo-sub-fetch", DELEGATE_SESSION_ID, "demo-agent-2", "general-purpose", DELEGATE_FOLDER, "working", null, "fetch", "웹 검색: playwright cli"],
  ["demo-sub-delete", DELEGATE_SESSION_ID, "demo-agent-3", "chore", DELEGATE_FOLDER, "working", null, "delete", ""],
  ["demo-sub-send", DELEGATE_SESSION_ID, "demo-agent-4", "release", DELEGATE_FOLDER, "working", null, "send", ""],
  ["demo-sub-delegate", DELEGATE_SESSION_ID, "demo-agent-5", "reviewer", DELEGATE_FOLDER, "working", null, "delegate", "reviewer에게 리뷰 맡김"],
];

export const DEMO_ALL: readonly AgentView[] = ALL_SPECS.map(fromAllSpec);

const CYCLE_KEY = "demo-cycle-main";
const CYCLE_SESSION_ID = "demo-cycle-session";
const CYCLE_FOLDER = "cycle-demo";

type CycleSpec = readonly [
  status: Status,
  waitingReason: WaitingReason | null,
  activity: Activity | null,
  bubble: string,
];

function fromCycleSpec(spec: CycleSpec, updatedAt: number): AgentView {
  const [status, waitingReason, activity, bubble] = spec;
  return {
    key: CYCLE_KEY,
    sessionId: CYCLE_SESSION_ID,
    agentId: null,
    agentType: null,
    folder: CYCLE_FOLDER,
    branch: null,
    status,
    waitingReason,
    activity,
    bubble,
    updatedAt,
    latencyMs: null,
  };
}

// prettier-ignore
const CYCLE_SPECS: readonly CycleSpec[] = [
  ["waiting", "permission", null, "승인 기다림: Bash 실행"],
  ["done", null, null, "끝났어요"],
  ["idle", null, null, ""],
  ["failed", null, null, ""],
  ["working", null, "think", ""],
  ["working", null, "read", "auth.ts 읽는 중"],
  ["working", null, "edit", "relay.ts 고치는 중"],
  ["working", null, "execute", "pnpm test 실행 중"],
  ["working", null, "search", `"useSession" 찾는 중`],
  ["working", null, "fetch", "웹 검색: playwright cli"],
  ["working", null, "delete", ""],
  ["working", null, "send", ""],
  ["working", null, "delegate", "reviewer에게 리뷰 맡김"],
  ["working", null, "other", ""],
];

/** 설계 §5.1 표의 14가지 (상태, 활동) 조합 — 표에 적힌 순서 그대로. */
export const DEMO_CYCLE: readonly AgentView[] = CYCLE_SPECS.map(fromCycleSpec);

const DEFAULT_PERIOD_MS = 6000;

function defaultSchedule(fn: () => void, ms: number): () => void {
  const id = setTimeout(fn, ms);
  return () => {
    clearTimeout(id);
  };
}

function cycleEntryAt(index: number): AgentView {
  const entry = DEMO_CYCLE[index % DEMO_CYCLE.length];
  if (entry === undefined) {
    throw new Error("demo-store: DEMO_CYCLE 인덱스 범위 밖");
  }
  return entry;
}

export function createDemoStore(
  mode: "all" | "cycle",
  options?: {
    schedule?: (fn: () => void, ms: number) => () => void;
    periodMs?: number;
  },
): OfficeStore {
  const schedule = options?.schedule ?? defaultSchedule;
  const periodMs = options?.periodMs ?? DEFAULT_PERIOD_MS;
  const listeners = new Set<() => void>();

  let index = 0;
  let snapshot: OfficeSnapshot = {
    connection: "open",
    agents: mode === "all" ? DEMO_ALL : [cycleEntryAt(0)],
  };
  // 구독자가 있는 동안만 돈다 — 없으면 걸지 않고, 마지막 구독 해제 때 취소해
  // 좀비 타이머가 쌓이지 않게 한다(아래 `subscribe`).
  let cancelScheduled: (() => void) | null = null;

  function scheduleNext(): void {
    cancelScheduled = schedule(tick, periodMs);
  }

  function tick(): void {
    index = (index + 1) % DEMO_CYCLE.length;
    snapshot = { connection: "open", agents: [cycleEntryAt(index)] };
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
