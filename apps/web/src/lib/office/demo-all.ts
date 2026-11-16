/**
 * 데모 — `?demo=all` 스냅샷(설계 §6). 팀 구역 4개(보이는) + 숨은 팀 2개를
 * 한 번에 채운다. `updatedAt`은 호출 시각(`now`) 기준이라, 소파에서 쉬는
 * 리드 하나만 실제로 10분(`REST_AFTER_MS`)보다 더 지난 값을 쓰고 그 밖은
 * `now` 그대로 둔다(Review Focus 4 — 모든 리드가 소파로 가지 않는다).
 *
 * 보이는 네 구역 모두 급함(waiting·failed)을 하나씩 둬, 숨은 대기 팀이
 * 자리 바꾸기(히스테리시스, 설계 §3.6)로 끼어들지 않게 멈춰 둔다 — 쉬는
 * 리드의 팀도 waiting 멤버가 있어 급함 0이 아니다. 역할 아이콘은 보이는
 * 캐릭터에 8종(모르는 `agentType` 하나 포함)이 모두 나오게 나눠 둔다.
 *
 * `// prettier-ignore` 자리값 배열 — [key, sessionId, agentId, agentType,
 * folder, status, waitingReason, activity, bubble, updatedAt과의 차이(ms),
 * branch].
 */

import type {
  Activity,
  AgentView,
  Status,
  WaitingReason,
} from "@agent-office/shared/screen";
import { REST_AFTER_MS } from "../render/rest.ts";

const DONE_BUBBLE = "다 했어요, 다음은?";
const REST_OFFSET_MS = -(REST_AFTER_MS + 60_000);

type Spec = readonly [
  key: string,
  sessionId: string,
  agentId: string | null,
  agentType: string | null,
  folder: string,
  status: Status,
  waitingReason: WaitingReason | null,
  activity: Activity | null,
  bubble: string,
  updatedAtOffsetMs: number,
  branch: string | null,
];

function fromSpec(spec: Spec, now: number): AgentView {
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
    offset,
    branch,
  ] = spec;
  return {
    key,
    sessionId,
    agentId,
    agentType,
    folder,
    branch,
    status,
    waitingReason,
    activity,
    bubble,
    updatedAt: now + offset,
    latencyMs: null,
  };
}

// prettier-ignore
const SPECS: readonly Spec[] = [
  // Z "demo-quarterly-report-service"(긴 이름 — 팻말 가운데 줄임) — 리드는 done·10분보다 지나(쉼), 팀에 waiting 멤버를
  // 둬 바꾸기 대상(급함 0)에서 뺀다.
  ["z0-lead", "demo-reports-main", null, null, "demo-quarterly-report-service", "done", null, null, DONE_BUBBLE, REST_OFFSET_MS, null],
  ["z0-waiting", "demo-reports-main", "z0-a1", "code-reviewer", "demo-quarterly-report-service", "waiting", "permission", null, "승인 기다림: PR 리뷰", 0, null],
  ["z0-edit", "demo-reports-main", "z0-a2", "general-purpose", "demo-quarterly-report-service", "working", null, "edit", "report.ts 고치는 중", 0, null],
  ["z0-read", "demo-reports-main", "z0-a3", "security", "demo-quarterly-report-service", "working", null, "read", "src\\auth.ts 읽는 중", 0, null],

  // Z "demo-crm" — 리드 둘(브랜치로 구분: main·stage-5/office-3d — 둘째는 기다림이라 굵은 이름표) + 서브
  // 다섯(마지막 z1-extra가 자리보다 많아 숨어 +1이 된다 — 배열 순서가 자리 배정 순서).
  ["z1-lead-a", "demo-crm-s1", null, null, "demo-crm", "working", null, "delegate", "reviewer에게 리뷰 맡김", 0, "main"],
  ["z1-explore", "demo-crm-s1", "z1-b1", "explore", "demo-crm", "working", null, "search", `"useSession" 찾는 중`, 0, null],
  ["z1-plan", "demo-crm-s1", "z1-b2", "plan", "demo-crm", "working", null, "execute", "pnpm test 실행 중", 0, null],
  ["z1-docs", "demo-crm-s1", "z1-b3", "docs-writer", "demo-crm", "working", null, "fetch", "웹 검색: playwright cli", 0, null],
  ["z1-unknown", "demo-crm-s1", "z1-b4", "custom-worker", "demo-crm", "waiting", "question", null, "답을 기다림", 0, null],
  ["z1-lead-b", "demo-crm-s2", null, null, "demo-crm", "waiting", "permission", null, "승인 기다림: Bash 실행", 0, "stage-5/office-3d"],
  ["z1-extra", "demo-crm-s1", "z1-b5", "general-purpose", "demo-crm", "working", null, "delete", "", 0, null],

  // Z "demo-pricing" — waiting 하나, send 활동 하나.
  ["z2-lead", "demo-pricing-main", null, null, "demo-pricing", "working", null, "think", "", 0, null],
  ["z2-waiting", "demo-pricing-main", "z2-a1", "general-purpose", "demo-pricing", "waiting", "permission", null, "승인 기다림: Bash 실행", 0, null],
  ["z2-send", "demo-pricing-main", "z2-a2", "general-purpose", "demo-pricing", "working", null, "send", "", 0, null],

  // Z "demo-search-svc" — waiting·failed 모두 둔다.
  ["z3-lead", "demo-search-main", null, null, "demo-search-svc", "working", null, "think", "", 0, null],
  ["z3-waiting", "demo-search-main", "z3-a1", "general-purpose", "demo-search-svc", "waiting", "permission", null, "승인 기다림: Bash 실행", 0, null],
  ["z3-failed", "demo-search-main", "z3-a2", "general-purpose", "demo-search-svc", "failed", null, null, "막힘: rate_limit", 0, null],

  // 숨은 팀 둘 — 하나는 waiting(`!+2팀`이 노랑), 하나는 조용함.
  ["h1-lead", "demo-hidden-one-main", null, null, "demo-hidden-one", "waiting", "permission", null, "승인 기다림: Bash 실행", 0, null],
  ["h2-lead", "demo-hidden-two-main", null, null, "demo-hidden-two", "working", null, "think", "", 0, null],
];

export function demoAll(now: number): readonly AgentView[] {
  return SPECS.map((spec) => fromSpec(spec, now));
}
