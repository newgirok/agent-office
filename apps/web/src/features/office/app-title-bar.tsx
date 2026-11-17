/**
 * 앱 모드(Electron) 창 제목 표시줄 — Windows 표준 형태(Microsoft Learn "Windows app title
 * bar"): 창 폭 전체 32px 띠, 왼쪽 16px 떨어진 16×16 아이콘, 그 16px 뒤 창 제목. 오른쪽
 * 최소화·최대화·닫기 버튼은 Windows가 같은 색 오버레이로 그린다(desktop
 * `TITLE_BAR_OVERLAY`). 띠만 끌기 영역이라 두 번 클릭(최대화/복원)·오른쪽 클릭(시스템
 * 메뉴)은 Windows가 해 준다. 창이 포커스를 잃으면 아이콘·제목을 흐리게 한다.
 */

import { useSyncExternalStore, type JSX } from "react";
import type {
  SummaryKind,
  SummaryPart,
} from "../../lib/office/office-summary.ts";
import styles from "./app-title-bar.module.css";

export const APP_TITLE = "에이전트 사무실";

const CHIP_CLASS: Record<SummaryKind, string | undefined> = {
  waiting: styles.chipWaiting,
  failed: styles.chipFailed,
  hidden: styles.chipHidden,
  "hidden-waiting": styles.chipHiddenWaiting,
};

/**
 * 아이콘 — 트레이 아이콘 "none"(빈 책상) 글자 배열(`apps/desktop/src/main/tray-icons.ts`)을
 * 픽셀 그대로 복사했다(새 그림이 아니라 에셋 대장에 있는 그림의 재사용, `F`=채움). desktop
 * 코드를 web 번들에 넣지 않으려고 복사해 둔다.
 */
const EMPTY = "................";
const DESK_TOP = "..FFFFFFFFFFFF..";
const DESK_LEG = "...FF......FF...";
const ICON_ROWS: readonly string[] = [
  ...Array<string>(9).fill(EMPTY),
  DESK_TOP,
  DESK_TOP,
  DESK_LEG,
  DESK_LEG,
  DESK_LEG,
  EMPTY,
  EMPTY,
];

interface Run {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/** 줄마다 이어진 `F`를 가로 막대 하나로 — 픽셀마다 `rect`를 만들지 않게. */
function iconRuns(rows: readonly string[]): Run[] {
  const runs: Run[] = [];
  rows.forEach((row, y) => {
    for (const match of row.matchAll(/F+/g)) {
      runs.push({ x: match.index, y, width: match[0].length });
    }
  });
  return runs;
}

const ICON_RUNS = iconRuns(ICON_ROWS);

function subscribeFocus(onChange: () => void): () => void {
  window.addEventListener("focus", onChange);
  window.addEventListener("blur", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    window.removeEventListener("blur", onChange);
  };
}

/**
 * 창 포커스 — `document.hasFocus()`를 window `focus`·`blur` 때 다시 읽는다. 앱 창은 숨긴 채
 * (`show: false`) 화면을 그린 뒤 보이므로 첫 렌더 땐 false이고, 창이 보이며 받는 `focus`가
 * 구독 전에 지나갈 수 있다(실제 창에서 확인) — `useSyncExternalStore`는 구독한 직후 값을 한 번
 * 더 읽어 그 사이 바뀐 것을 놓치지 않는다.
 */
function useWindowFocused(): boolean {
  return useSyncExternalStore(subscribeFocus, () => document.hasFocus());
}

export function AppTitleBar(props: {
  summary: readonly SummaryPart[];
}): JSX.Element {
  const focused = useWindowFocused();
  const className = focused
    ? styles.bar
    : `${styles.bar ?? ""} ${styles.inactive ?? ""}`;
  return (
    <header className={className}>
      <div className={styles.area}>
        <svg
          className={styles.icon}
          viewBox="0 0 16 16"
          width={16}
          height={16}
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          {ICON_RUNS.map((run) => (
            <rect
              key={`${run.x},${run.y}`}
              x={run.x}
              y={run.y}
              width={run.width}
              height={1}
            />
          ))}
        </svg>
        <span className={styles.title}>{APP_TITLE}</span>
        <span className={styles.summary} role="status">
          {props.summary.map((part) => (
            <span
              key={part.kind}
              className={`${styles.chip ?? ""} ${CHIP_CLASS[part.kind] ?? ""}`}
            >
              {/* 역할 없는 span의 aria-label은 화면 읽기 도구가 무시한다 — 긴 글을 늘 읽히고
                  (짧은 글 단계에선 CSS로 눈에만 숨김) 짧은 글은 읽지 않게 한다. */}
              <span className={styles.long}>{part.text}</span>
              {/* title은 짧은 글 쪽에만 둔다 — 긴 글이 보이는 단계는 .short가
                  display: none이라 호버 대상이 안 되고(같은 말이 또 뜨는 중복을
                  막는다), 짧은 글이 보이는 단계에서만 호버로 긴 글을 읽을 수 있다. */}
              <span
                className={styles.short}
                aria-hidden="true"
                title={part.text}
              >
                {part.short}
              </span>
            </span>
          ))}
        </span>
      </div>
    </header>
  );
}
