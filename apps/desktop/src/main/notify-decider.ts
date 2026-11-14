/**
 * 알림 결정 — 3단계 설계 §3.5, 컨트롤러 결정(Ruling 17)로 본문을 바꿈. 순수 함수만
 * (Electron 없음) — 접착은 `notifier.ts`.
 *
 * 본문에 이벤트 글(폴더·agentType·말풍선)을 넣지 않는다 — Windows 알림 센터가 알림을
 * 디스크(알림 기록 DB)에 남기므로, 거기에 넣으면 S6("에이전트 이벤트·말풍선·폴더 이름은
 * 저장하지 않는다")를 OS가 대신 어기게 된다. 고정 문구 + 숫자만 담는다.
 */

import type { AgentView, Status } from "@agent-office/shared";
import type { Settings } from "./settings.ts";

type NotifyKind = "waiting" | "done";

export interface NotifyDecision {
  /** 묶인 알림에 들어간 key들(쿨다운을 지나 실제로 이 알림에 포함된 것만). */
  readonly keys: readonly string[];
  readonly kind: NotifyKind;
  readonly title: string;
  readonly body: string;
}

const TITLE = "에이전트 사무실";
const DONE_BODY = "에이전트가 일을 마쳤어요";

function waitingBody(waitingCount: number): string {
  return waitingCount >= 2
    ? `기다리는 에이전트가 ${waitingCount}명 있어요`
    : "기다리는 에이전트가 있어요";
}

export function createNotifyDecider(options: { cooldownMs: number }): {
  next(
    agents: readonly AgentView[],
    now: number,
    settings: Pick<Settings, "notifyWaiting" | "notifyDone">,
  ): readonly NotifyDecision[];
} {
  let hasBaseline = false;
  const lastStatus = new Map<string, Status>();
  // 종류별로 따로 잰다 — 기다림 알림 직후 끝나도 끝남 알림이 묻히지 않게.
  const lastNotifiedAt: Record<NotifyKind, Map<string, number>> = {
    waiting: new Map(),
    done: new Map(),
  };

  function onCooldown(kind: NotifyKind, key: string, now: number): boolean {
    const last = lastNotifiedAt[kind].get(key);
    return last !== undefined && now - last < options.cooldownMs;
  }

  function next(
    agents: readonly AgentView[],
    now: number,
    settings: Pick<Settings, "notifyWaiting" | "notifyDone">,
  ): readonly NotifyDecision[] {
    const currentKeys = new Set(agents.map((agent) => agent.key));
    for (const key of lastStatus.keys()) {
      if (!currentKeys.has(key)) {
        lastStatus.delete(key);
        lastNotifiedAt.waiting.delete(key);
        lastNotifiedAt.done.delete(key);
      }
    }

    if (!hasBaseline) {
      hasBaseline = true;
      for (const agent of agents) {
        lastStatus.set(agent.key, agent.status);
      }
      return [];
    }

    const waitingTransitions: string[] = [];
    const doneTransitions: string[] = [];
    for (const agent of agents) {
      const previous = lastStatus.get(agent.key);
      if (agent.status === "waiting" && previous !== "waiting") {
        waitingTransitions.push(agent.key);
      }
      if (agent.status === "done" && previous !== "done") {
        doneTransitions.push(agent.key);
      }
      lastStatus.set(agent.key, agent.status);
    }

    const decisions: NotifyDecision[] = [];

    if (settings.notifyWaiting && waitingTransitions.length > 0) {
      const eligible = waitingTransitions.filter(
        (key) => !onCooldown("waiting", key, now),
      );
      if (eligible.length > 0) {
        const waitingCount = agents.filter(
          (agent) => agent.status === "waiting",
        ).length;
        decisions.push({
          keys: eligible,
          kind: "waiting",
          title: TITLE,
          body: waitingBody(waitingCount),
        });
        for (const key of eligible) {
          lastNotifiedAt.waiting.set(key, now);
        }
      }
    }

    if (settings.notifyDone && doneTransitions.length > 0) {
      const eligible = doneTransitions.filter(
        (key) => !onCooldown("done", key, now),
      );
      if (eligible.length > 0) {
        decisions.push({
          keys: eligible,
          kind: "done",
          title: TITLE,
          body: DONE_BODY,
        });
        for (const key of eligible) {
          lastNotifiedAt.done.set(key, now);
        }
      }
    }

    return decisions;
  }

  return { next };
}
