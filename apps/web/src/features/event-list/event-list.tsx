/**
 * 화면 글 목록 — 설계 §4.6. 2단계에서 사무실로 다시 그릴 자리라 단순하게 둔다.
 *
 * 세션(폴더·브랜치)별로 묶고, 행마다 에이전트·상태·활동·말풍선·시각·지연을
 * React 텍스트로만 그린다(S5 — `dangerouslySetInnerHTML` 금지).
 */

import { useSyncExternalStore, type JSX } from "react";
import type { AgentView } from "@agent-office/shared/screen";
import type {
  OfficeSnapshot,
  OfficeStore,
} from "../../lib/office/office-store.ts";
import styles from "./event-list.module.css";

const CONNECTION_LABEL: Record<OfficeSnapshot["connection"], string> = {
  connecting: "연결 중",
  open: "연결됨",
  reconnecting: "다시 연결 중",
};

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

function formatTime(updatedAt: number): string {
  const date = new Date(updatedAt);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function formatLatency(latencyMs: number | null): string {
  return latencyMs === null ? "—" : `${latencyMs}ms`;
}

interface SessionGroup {
  sessionId: string;
  folder: string;
  branch: string | null;
  agents: AgentView[];
}

function groupBySession(agents: readonly AgentView[]): SessionGroup[] {
  const groups = new Map<string, SessionGroup>();
  for (const agentView of agents) {
    const group = groups.get(agentView.sessionId);
    if (group === undefined) {
      groups.set(agentView.sessionId, {
        sessionId: agentView.sessionId,
        folder: agentView.folder,
        branch: agentView.branch,
        agents: [agentView],
      });
    } else {
      group.agents.push(agentView);
    }
  }
  return [...groups.values()];
}

export function EventList(props: { store: OfficeStore }): JSX.Element {
  // `OfficeStore`의 `subscribe`·`getSnapshot`은 함수 타입 프로퍼티라 매 렌더
  // 같은 레퍼런스다 — 여기서 새 화살표 함수로 감싸면 그 안정성이 깨져
  // 렌더마다 구독이 풀렸다 다시 걸리므로 그대로 넘긴다.
  const snapshot = useSyncExternalStore(
    props.store.subscribe,
    props.store.getSnapshot,
  );
  const groups = groupBySession(snapshot.agents);

  return (
    <div className={styles.root}>
      <p className={styles.connection}>
        {CONNECTION_LABEL[snapshot.connection]}
      </p>
      {groups.map((group) => (
        <section key={group.sessionId} className={styles.session}>
          <h2 className={styles.sessionTitle}>
            {group.folder} · {group.branch ?? "—"}
          </h2>
          <ul className={styles.rows}>
            {group.agents.map((agentView) => (
              <li key={agentView.key} className={styles.row}>
                <span>
                  {agentView.agentId === null
                    ? "메인"
                    : (agentView.agentType ?? "서브에이전트")}
                </span>
                <span>{agentView.status}</span>
                <span>{agentView.activity ?? "—"}</span>
                <span>{agentView.bubble}</span>
                <span>{formatTime(agentView.updatedAt)}</span>
                <span>지연 {formatLatency(agentView.latencyMs)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
