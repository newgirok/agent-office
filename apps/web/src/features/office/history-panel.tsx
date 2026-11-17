/**
 * 기록 창 — Task B3. 누른 캐릭터의 머리·최근 `HISTORY_MAX`줄을 보여 준다(설계 §6).
 * `Esc`·창 밖 누르기(`pointerdown`)·닫기 버튼 모두 `onClose`. 열릴 때 닫기 버튼에
 * 포커스를 두고, 닫히면 열기 전 포커스(이름표로 열었으면 그 버튼)로 되돌린다. 배치된 뒤
 * 잰 실제 크기를 `onSize`로 알려 부모가 그 크기로 자리를 정한다(최종 리뷰 I-2). 글은
 * React 텍스트로만 그려 S5를 지킨다(`innerHTML` 없음) — 말풍선 글이 HTML 모양이어도
 * 그대로 보일 뿐 태그가 되지 않는다.
 */

import { useEffect, useLayoutEffect, useRef, type JSX } from "react";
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

export interface PanelSize {
  readonly width: number;
  readonly height: number;
}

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
  onSize?: (size: PanelSize) => void;
}): JSX.Element {
  const { agent, zone, lines, now, at, onClose, onSize } = props;
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // 열릴 때 닫기 버튼에 포커스, 닫히면(언마운트) 열기 전 포커스로 되돌린다(이름표로
  // 열었으면 클릭이 이미 그 버튼에 포커스를 둔 뒤라 그 버튼으로 돌아간다). 포커스가 이미
  // 창 밖 다른 곳(예: 키보드로 옮겨 간 다른 이름표 — 그 이름표가 새 창을 연다)에 있으면
  // 빼앗지 않는다. 창이 DOM에서 빠지면 안에 있던 포커스는 body로 간다.
  useEffect(() => {
    const opener = document.activeElement;
    const panel = panelRef.current;
    closeRef.current?.focus();
    return () => {
      const active = document.activeElement;
      const focusWasInPanel =
        active === null ||
        active === document.body ||
        (panel !== null && panel.contains(active));
      if (
        focusWasInPanel &&
        opener instanceof HTMLElement &&
        document.contains(opener)
      ) {
        opener.focus();
      }
    };
  }, []);

  // 실제 크기(줄바꿈·max-height 반영)를 그리기 전에 잰다 — 줄이 바뀌면 다시, 같은 줄이라도
  // 크기가 바뀌면(창 폭이 줄어 더 접힘 등) ResizeObserver로 다시.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (panel === null || onSize === undefined) return;
    const report = onSize;
    function measure(): void {
      if (panel === null) return;
      report({ width: panel.offsetWidth, height: panel.offsetHeight });
    }
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [onSize, lines]);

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
      data-history-panel=""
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
