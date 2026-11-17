/**
 * 사무실 화면 — 설계 §6. 위: 연결 상태 한 줄과 사무실(캔버스 + 말풍선·이름표
 * 오버레이), 아래: 접힌 글 목록(사무실이 못 그린 캐릭터·스크린리더용 대안·디버깅).
 * 사무실 전체를 에러 경계로 감싼다. 캐릭터 위치·프레임은 React state에 두지 않고
 * `startOfficeScene`의 렌더 루프가 갖는다(프론트엔드 규칙).
 */

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
} from "react";
import type { AgentView } from "@agent-office/shared/screen";
import type {
  OfficeSnapshot,
  OfficeStore,
} from "../../lib/office/office-store.ts";
import type {
  HiddenTeams,
  StatusCounts,
} from "../../lib/office/office-summary.ts";
import {
  countStatuses,
  NO_HIDDEN_TEAMS,
  summaryParts,
  windowTitle,
} from "../../lib/office/office-summary.ts";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import { EventListErrorBoundary } from "../event-list/event-list-error-boundary.tsx";
import { EventList } from "../event-list/event-list.tsx";
import { APP_TITLE, AppTitleBar } from "./app-title-bar.tsx";
import { OfficeErrorBoundary } from "./office-error-boundary.tsx";
import type { OfficeScene } from "./office-scene.ts";
import { startOfficeScene } from "./office-scene.ts";
import styles from "./office-view.module.css";
import { historyPanelElement, useHistoryPanel } from "./use-history-panel.tsx";

type MountRenderer = (host: HTMLElement) => Promise<OfficeRenderer>;
type OfficeMode = "app" | "browser";

const TITLE_BASE = "agent-office";

const CONNECTION_LABEL: Record<OfficeSnapshot["connection"], string> = {
  connecting: "연결 중",
  open: "연결됨",
  reconnecting: "다시 연결 중",
};

/** 앱 모드 전용 — 창 전체를 사무실로 쓰는 동안 브라우저 기본 body 여백을 뺀다. */
function useNoBodyMargin(enabled: boolean): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    const { style } = document.body;
    const prev = style.margin;
    style.margin = "0";
    return () => {
      style.margin = prev;
    };
  }, [enabled]);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** three는 여기서 처음 불릴 때만 읽는다(별도 청크) — 테스트(jsdom)는 가짜를 넘겨 읽지 않는다. */
async function mountThree(host: HTMLElement): Promise<OfficeRenderer> {
  const { mountThreeRenderer } =
    await import("../../lib/render3d/three-renderer.ts");
  return mountThreeRenderer(host, { reducedMotion: prefersReducedMotion() });
}

function asError(error: unknown): Error {
  return error instanceof Error
    ? error
    : new Error("사무실 렌더러를 붙이지 못했습니다");
}

function OfficeStage(props: {
  store: OfficeStore;
  connection: OfficeSnapshot["connection"];
  mountRenderer: MountRenderer;
  badge: string | undefined;
  mode: OfficeMode;
  counts: StatusCounts;
  agents: readonly AgentView[];
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  // 렌더러는 처음 받은 것만 쓴다 — 렌더마다 새 함수가 와도 렌더러를 다시 붙이지 않게.
  const mountRef = useRef(props.mountRenderer);
  const [failure, setFailure] = useState<Error | null>(null);
  const [hidden, setHidden] = useState<HiddenTeams>(NO_HIDDEN_TEAMS);
  // 장면에 넘기는 콜백도 렌더러처럼 처음 것만 — setHidden은 이미 안정적이지만 같은 방식으로.
  const onHiddenTeamsRef = useRef(setHidden);
  // 장면이 비동기로 늦게 마운트돼 effect 밖(선택 동기화 effect)에서도 읽어야 한다.
  const sceneRef = useRef<OfficeScene | null>(null);
  const { store, mode } = props;
  useNoBodyMargin(mode === "app");
  const history = useHistoryPanel(store, props.agents, hostRef);

  useEffect(() => {
    const host = hostRef.current;
    const overlayHost = overlayRef.current;
    if (host === null || overlayHost === null) return;
    const controller = new AbortController();
    startOfficeScene({
      host,
      overlayHost,
      store,
      mountRenderer: mountRef.current,
      reducedMotion: prefersReducedMotion(),
      now: () => performance.now(),
      document,
      signal: controller.signal,
      onHiddenTeams: (next) => {
        onHiddenTeamsRef.current(next);
      },
      onSelect: history.onSelect,
      ...(window.agentOffice === undefined
        ? {}
        : { bridge: window.agentOffice }),
    }).then(
      (started) => {
        if (controller.signal.aborted) {
          started.destroy();
        } else {
          sceneRef.current = started;
          // store·mode가 바뀌어 장면이 다시 만들어졌을 때(선택은 그대로라 아래
          // 선택 동기화 effect는 다시 안 돎) 새 장면에도 선택 테두리를 맞춘다.
          started.setSelected(history.selectedKeyRef.current);
        }
      },
      (error: unknown) => {
        // 마운트 실패(WebGL 없음 등)는 에러 경계가 받게 렌더 중에 다시 던진다.
        if (!controller.signal.aborted) setFailure(asError(error));
      },
    );
    return () => {
      controller.abort();
      sceneRef.current?.destroy();
      sceneRef.current = null;
      // 다음 장면은 숨은 팀이 바뀔 때만 알린다 — 지난 장면의 칩이 남지 않게 비운다.
      setHidden(NO_HIDDEN_TEAMS);
    };
    // history.selectedKeyRef는 useHistoryPanel 안 useRef라 늘 같은 객체(넣어도 장면은 그대로)인데 규칙이 못 알아본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 다른 훅이 돌려준 안정 ref, deps엔 바뀌면 장면을 다시 만들 값만.
  }, [store, mode, history.onSelect]);

  // 기록 창이 열고 닫히거나 선택된 에이전트가 바뀌면 이름표의 선택 표시도 맞춘다.
  useEffect(() => {
    sceneRef.current?.setSelected(history.selectedKey);
  }, [history.selectedKey]);

  if (failure !== null) throw failure;

  const summary = summaryParts(props.counts, hidden);

  if (mode === "app") {
    // 위 제목 표시줄 띠 + 그 아래 남는 영역 전체가 사무실 영역(배율은 그 크기로 정해진다).
    return (
      <div className={styles.appWindow}>
        <AppTitleBar summary={summary} />
        <div className={styles.appViewport} aria-label="에이전트 사무실">
          <div ref={hostRef} className={styles.stage}>
            <div ref={overlayRef} className={styles.overlay} />
            {historyPanelElement(history)}
          </div>
          {props.connection === "open" ? null : (
            <p className={styles.reconnecting} role="status">
              다시 연결 중
            </p>
          )}
        </div>
      </div>
    );
  }

  const summaryText =
    summary.length === 0
      ? ""
      : ` · ${summary.map((part) => part.text).join(" · ")}`;

  return (
    <>
      <p className={styles.connection} role="status">
        {CONNECTION_LABEL[props.connection]}
        {props.badge !== undefined ? ` · ${props.badge}` : ""}
        {summaryText}
      </p>
      <div className={styles.viewport}>
        <div ref={hostRef} className={styles.stage}>
          <div ref={overlayRef} className={styles.overlay} />
          {historyPanelElement(history)}
        </div>
      </div>
      <details className={styles.list}>
        <summary>글 목록</summary>
        <EventListErrorBoundary>
          <EventList store={store} showConnection={false} />
        </EventListErrorBoundary>
      </details>
    </>
  );
}

export function OfficeView(props: {
  store: OfficeStore;
  mountRenderer?: MountRenderer;
  badge?: string;
  mode?: OfficeMode;
}): JSX.Element {
  const snapshot = useSyncExternalStore(
    props.store.subscribe,
    props.store.getSnapshot,
  );
  const mode = props.mode ?? "browser";
  const counts = useMemo(
    () => countStatuses(snapshot.agents),
    [snapshot.agents],
  );

  useEffect(() => {
    document.title = windowTitle(
      mode === "app" ? APP_TITLE : TITLE_BASE,
      counts,
    );
  }, [counts, mode]);

  return (
    <OfficeErrorBoundary store={props.store}>
      <OfficeStage
        store={props.store}
        connection={snapshot.connection}
        mountRenderer={props.mountRenderer ?? mountThree}
        badge={props.badge}
        mode={mode}
        counts={counts}
        agents={snapshot.agents}
      />
    </OfficeErrorBoundary>
  );
}
