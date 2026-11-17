/**
 * 기록 창 — Task B3. 누른 캐릭터의 머리·최근 `HISTORY_MAX`줄을 보여 준다(설계 §6).
 * `Esc`·창 밖 누르기(`pointerdown`)·닫기 버튼 모두 `onClose`. 열릴 때 닫기 버튼에
 * 포커스를 두고, 닫히면 열기 전 포커스(이름표로 열었으면 그 버튼)로 되돌린다. 글은
 * React 텍스트로만 그려 S5를 지킨다(`innerHTML` 없음) — 말풍선 글이 HTML 모양이어도
 * 그대로 보일 뿐 태그가 되지 않는다.
 */

import { useEffect, useRef, type JSX } from "react";
import type { AgentView, Status } from "@agent-office/shared/screen";
import type { HistoryLine } from "../../lib/office/agent-history.ts";
import { relativeTime } from "../../lib/office/relative-time.ts";
import { roleOf } from "../../lib/render/role.ts";
import { teamColorOf } from "../../lib/render/team-colors.ts";
import type { ScreenPoint } from "../../lib/render/view-fit.ts";
import styles from "./history-panel.module.css";

/** PRD 상태 표(docs/prd.md "2. 상태·활동 → 행동")의 낱말 그대로. */
const STATUS_WORD: Record<Status, string> = {
  working: "일하는 중",
  waiting: "기다림",
  done: "끝냄",
  idle: "쉼",
  failed: "막힘",
};

/** 몸의 점에 다는 상태 — 기다림·막힘만(설계 §2.2 — 기다림·막힘이 가장 먼저 보여야 한다). */
const DOT_LABEL: Partial<Record<Status, string>> = {
  waiting: "기다림",
  failed: "막힘",
};

const DOT_CLASS: Partial<Record<Status, string | undefined>> = {
  waiting: styles.dotWaiting,
  failed: styles.dotFailed,
};

/** 말풍선이 아직 없어 줄이 0개일 때 몸에 두는 안내 — 빈 몸이 고장처럼 보이지 않게. */
const EMPTY_TEXT = "아직 기록이 없어요";

/** 팀 구역이 없을 때(zone === null)의 머리 띠 색 — 진갈(이름표·말풍선 테두리와 같은 값). */
const DEFAULT_ACCENT = "#2b1d1a";

/** 역할 글 — 리드(`agentId === null`)는 브랜치 전체를 ` · `로 덧붙인다. */
function roleText(agent: AgentView, role: string): string {
  if (agent.agentId !== null || agent.branch === null) return role;
  return `${role} · ${agent.branch}`;
}

export function HistoryPanel(props: {
  agent: AgentView;
  zone: number | null;
  lines: readonly HistoryLine[];
  now: number;
  at: ScreenPoint;
  onClose: () => void;
}): JSX.Element {
  const { agent, zone, lines, now, at, onClose } = props;
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // 열릴 때 닫기 버튼에 포커스, 닫히면(언마운트) 열기 전 포커스로 되돌린다(이름표로
  // 열었으면 클릭이 이미 그 버튼에 포커스를 둔 뒤라 그 버튼으로 돌아간다).
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && document.contains(opener)) {
        opener.focus();
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") onClose();
    }
    function handlePointerDown(event: PointerEvent): void {
      const panel = panelRef.current;
      if (
        panel !== null &&
        event.target instanceof Node &&
        !panel.contains(event.target)
      ) {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [onClose]);

  const role = roleOf(agent).text;
  const accent = teamColorOf(zone)?.accent ?? DEFAULT_ACCENT;
  const ordered = [...lines].reverse(); // 최신이 위

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={`${role} 최근 기록`}
      className={styles.panel}
      style={{ left: at.x, top: at.y }}
    >
      <div className={styles.head}>
        <span className={styles.accent} style={{ background: accent }} />
        <div className={styles.headText}>
          <span className={styles.role}>{roleText(agent, role)}</span>
          <span className={styles.folder}>{agent.folder}</span>
          <span className={styles.status}>{STATUS_WORD[agent.status]}</span>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.close}
          aria-label="닫기"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <ul className={styles.body}>
        {ordered.length === 0 ? (
          <li className={styles.empty}>{EMPTY_TEXT}</li>
        ) : null}
        {ordered.map((line, index) => (
          <li key={`${line.at}-${index}`} className={styles.line}>
            {DOT_LABEL[line.status] !== undefined ? (
              <span
                role="img"
                className={`${styles.dot ?? ""} ${DOT_CLASS[line.status] ?? ""}`}
                aria-label={DOT_LABEL[line.status]}
              />
            ) : null}
            <span className={styles.time}>{relativeTime(line.at, now)}</span>
            <span className={styles.text}>{line.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
