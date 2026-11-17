/**
 * 기록 창 — Task B3. 누른 캐릭터의 머리·최근 `HISTORY_MAX`줄을 보여 준다(설계 §6).
 * `Esc`·창 밖 누르기(`pointerdown`)·닫기 버튼 모두 `onClose`. 열릴 때 닫기 버튼에
 * 포커스를 두고, 닫히면 열기 전 포커스(이름표로 열었으면 그 버튼)로 되돌린다. 배치된 뒤
 * 잰 실제 크기를 `onSize`로 알려 부모가 그 크기로 자리를 정한다(최종 리뷰 I-2). 글은
 * React 텍스트로만 그려 S5를 지킨다(`innerHTML` 없음) — 말풍선 글이 HTML 모양이어도
 * 그대로 보일 뿐 태그가 되지 않는다.
 *
 * 머리의 역할·브랜치 글·프로젝트 이름은(설계 §3.4) CSS 끝 말줄임 대신 `middleEllipsis`로
 * 가운데를 줄인다. `.headText`는 테두리·패딩이 없어 `clientWidth`가 바로 글 칸 폭이라
 * 그것 하나만 잰다(`.role`·`.folder`는 같은 세로 flex 칸이라 폭이 같다). 아직 안 쟀으면
 * 원문 그대로, 줄였으면 `title`에 전체 이름.
 */

import { useEffect, useLayoutEffect, useRef, useState, type JSX } from "react";
import type { AgentView, Status } from "@agent-office/shared/screen";
import type { HistoryLine } from "../../lib/office/agent-history.ts";
import { relativeTime } from "../../lib/office/relative-time.ts";
import { middleEllipsis } from "../../lib/render/middle-ellipsis.ts";
import { OVERLAY_FONT_FAMILY } from "../../lib/render/overlay-font.ts";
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

/** 머리 글(역할·브랜치, 프로젝트) 폭 재기 — `.panel` 글꼴(12px, `OVERLAY_FONT_FAMILY`),
 * `.role`은 굵게(600). `OffscreenCanvas`가 없으면(jsdom 등) 글자 수 × 7로 어림잡는다. */
export function headTextMeasure(): (text: string, bold: boolean) => number {
  const fallback = (text: string): number => text.length * 7;
  if (typeof OffscreenCanvas === "undefined") return fallback;
  const ctx = new OffscreenCanvas(1, 1).getContext("2d");
  if (ctx === null) return fallback;
  return (text, bold) => {
    ctx.font = `${bold ? "600 " : ""}12px ${OVERLAY_FONT_FAMILY}`;
    return ctx.measureText(text).width;
  };
}

const measureHead = headTextMeasure();

/** `width`가 안 쟀으면(0) 원문 그대로, 쟀으면 가운데 줄임. */
function fitHeadText(
  text: string,
  width: number,
  bold: boolean,
): { fitted: string; truncated: boolean } {
  if (!(width > 0)) return { fitted: text, truncated: false };
  const fitted = middleEllipsis(text, width, (s) => measureHead(s, bold));
  return { fitted, truncated: fitted !== text };
}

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
  const headTextRef = useRef<HTMLDivElement>(null);
  const [headWidth, setHeadWidth] = useState(0);

  // `.headText`의 실제 칸 폭(테두리·패딩 없음, `.role`·`.folder`와 같은 폭) — 역할·브랜치·
  // 프로젝트 이름 가운데 줄임에 쓴다. 글이 바뀌어도 칸 폭은 안 바뀌니(부모가 정하는 폭) 글
  // 목록은 deps에 안 둔다 — 창 크기 자체가 바뀌면(ResizeObserver) 다시.
  useLayoutEffect(() => {
    const el = headTextRef.current;
    if (el === null) return;
    function measure(): void {
      if (el === null) return;
      setHeadWidth(el.clientWidth);
    }
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
  const fullRole = roleText(agent, role);
  const roleFit = fitHeadText(fullRole, headWidth, true);
  const folderFit = fitHeadText(agent.folder, headWidth, false);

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
        <div ref={headTextRef} className={styles.headText}>
          <span
            className={styles.role}
            title={roleFit.truncated ? fullRole : undefined}
          >
            {roleFit.fitted}
          </span>
          <span
            className={styles.folder}
            title={folderFit.truncated ? agent.folder : undefined}
          >
            {folderFit.fitted}
          </span>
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
