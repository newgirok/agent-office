/**
 * 데모 — `?demo=cycle` 순환(설계 §6). 메인 하나(같은 `key`)가 지금처럼
 * 설계 §5.1 표 14가지를 표 순서로 거치고(`DEMO_CYCLE_LENGTH`), 그 위에
 * 팀 장면(브리프 대본)을 더한다 — `demoCycleAt(index, now)`가 그 index일
 * 때의 전체 `AgentView[]`를 낸다. `now`는 실제(또는 가짜) 현재 시각 —
 * 쉬기 판단(`rest.ts`)이 보는 벽시계와 같은 기준이어야 한다.
 *
 * 늘 있는 팀: `team-b`(리드 + 서브 여섯, 자리는 6개라 한 명 숨음),
 * `team-c`(리드만), `team-d`(리드만, working), 숨은 다섯째 `team-e`.
 * - index 2~4: team-b의 숨은 서브(`team-b-sub-6`)가 waiting → 가장 조용한
 *   (가장 오래 전 `updatedAt`) 앉은 서브와 자리를 바꾼다.
 * - index 4~9: team-c 리드가 done·10분보다 지난 값 → 소파에서 쉰다.
 * - index 7~9: team-e가 waiting → 보이는 팀 중 가장 조용한 team-c와
 *   바뀐다(쉬던 리드까지 함께 숨는다).
 * - index 10~11: team-d 리드가 done·10분보다 지난 값 → 소파. index 12부터
 *   새 행(working, `now`) → 자기 자리로.
 */

import type {
  Activity,
  AgentView,
  Status,
  WaitingReason,
} from "@agent-office/shared/screen";
import { REST_AFTER_MS } from "../render/rest.ts";

export const DEMO_CYCLE_LENGTH = 14;

const REST_OFFSET_MS = -(REST_AFTER_MS + 60_000);

const MAIN_KEY = "demo-cycle-main";
const MAIN_SESSION = "demo-cycle-session";
const MAIN_FOLDER = "cycle-demo";

type CycleSpec = readonly [
  status: Status,
  waitingReason: WaitingReason | null,
  activity: Activity | null,
  bubble: string,
];

// prettier-ignore
const CYCLE_SPECS: readonly CycleSpec[] = [
  ["waiting", "permission", null, "승인 기다림: Bash 실행"],
  ["done", null, null, "다 했어요, 다음은?"],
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

function mainAgent(index: number, now: number): AgentView {
  const spec = CYCLE_SPECS[index % DEMO_CYCLE_LENGTH];
  if (spec === undefined) {
    throw new Error("demo-cycle: index가 DEMO_CYCLE_LENGTH 범위 밖");
  }
  const [status, waitingReason, activity, bubble] = spec;
  return {
    key: MAIN_KEY,
    sessionId: MAIN_SESSION,
    agentId: null,
    agentType: null,
    folder: MAIN_FOLDER,
    branch: null,
    status,
    waitingReason,
    activity,
    bubble,
    updatedAt: now,
    latencyMs: null,
  };
}

function row(
  key: string,
  sessionId: string,
  agentId: string | null,
  agentType: string | null,
  folder: string,
  status: Status,
  activity: Activity | null,
  updatedAt: number,
  bubble = "",
  waitingReason: WaitingReason | null = null,
): AgentView {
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
    updatedAt,
    latencyMs: null,
  };
}

const TEAM_B_FOLDER = "team-b";
const TEAM_B_SESSION = "team-b-s";

/** 앉은 서브 다섯 — key, agentId, 시간 차(ms, 작을수록 먼저 바꾸기 대상). */
// prettier-ignore
const TEAM_B_SUBS: readonly (readonly [key: string, agentId: string, offsetMs: number])[] = [
  ["team-b-sub-1", "b-a1", -50_000],
  ["team-b-sub-2", "b-a2", -40_000],
  ["team-b-sub-3", "b-a3", -90_000],
  ["team-b-sub-4", "b-a4", -30_000],
  ["team-b-sub-5", "b-a5", -20_000],
];

/** 리드 + 서브 여섯 — 서브 여섯째(숨은 쪽)가 index 2~4에만 waiting. */
function teamB(index: number, now: number): AgentView[] {
  const hiddenWaiting = index >= 2 && index <= 4;
  const lead = row(
    "team-b-lead",
    TEAM_B_SESSION,
    null,
    null,
    TEAM_B_FOLDER,
    "working",
    "edit",
    now,
  );
  const seated = TEAM_B_SUBS.map(([key, agentId, offset]) =>
    row(
      key,
      TEAM_B_SESSION,
      agentId,
      "general-purpose",
      TEAM_B_FOLDER,
      "working",
      "edit",
      now + offset,
    ),
  );
  const hidden = row(
    "team-b-sub-6",
    TEAM_B_SESSION,
    "b-a6",
    "general-purpose",
    TEAM_B_FOLDER,
    hiddenWaiting ? "waiting" : "working",
    hiddenWaiting ? null : "edit",
    now - 10_000,
    hiddenWaiting ? "승인 기다림: Bash 실행" : "",
    hiddenWaiting ? "permission" : null,
  );
  return [lead, ...seated, hidden];
}

/** 리드만 — index 4~9는 done·10분보다 지나 쉰다. */
function teamC(index: number, now: number): AgentView {
  const resting = index >= 4 && index <= 9;
  return row(
    "team-c-lead",
    "team-c-s",
    null,
    null,
    "team-c",
    resting ? "done" : "working",
    resting ? null : "read",
    resting ? now + REST_OFFSET_MS : now,
    resting ? "다 했어요, 다음은?" : "",
  );
}

/** 리드만(working) — index 10~11만 done·10분보다 지나 쉬고, 12부터 복귀. */
function teamD(index: number, now: number): AgentView {
  const resting = index === 10 || index === 11;
  return row(
    "team-d-lead",
    "team-d-s",
    null,
    null,
    "team-d",
    resting ? "done" : "working",
    resting ? null : "execute",
    resting ? now + REST_OFFSET_MS : now,
    resting ? "다 했어요, 다음은?" : "",
  );
}

/** 숨은 다섯째 팀 — index 7~9만 waiting(가장 조용한 team-c와 바뀐다). */
function teamE(index: number, now: number): AgentView {
  const waiting = index >= 7 && index <= 9;
  return row(
    "team-e-lead",
    "team-e-s",
    null,
    null,
    "team-e",
    waiting ? "waiting" : "working",
    waiting ? null : "think",
    now,
    waiting ? "승인 기다림: Bash 실행" : "",
    waiting ? "permission" : null,
  );
}

export function demoCycleAt(index: number, now: number): readonly AgentView[] {
  return [
    mainAgent(index, now),
    ...teamB(index, now),
    teamC(index, now),
    teamD(index, now),
    teamE(index, now),
  ];
}
