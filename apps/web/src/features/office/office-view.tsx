/**
 * 사무실 화면 — 설계 §6. 위: 연결 상태 한 줄과 사무실(캔버스 + 말풍선·이름표
 * 오버레이), 아래: 접힌 글 목록(사무실이 못 그린 캐릭터·스크린리더용 대안·디버깅).
 * 사무실 전체를 에러 경계로 감싼다. 캐릭터 위치·프레임은 React state에 두지 않고
 * `startOfficeScene`의 렌더 루프가 갖는다(프론트엔드 규칙).
 */

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
} from "react";
import type {
  OfficeSnapshot,
  OfficeStore,
} from "../../lib/office/office-store.ts";
import { waitingTitle } from "../../lib/office/waiting-title.ts";
import type { OfficeRenderer } from "../../lib/render/pixi-renderer.ts";
import { EventListErrorBoundary } from "../event-list/event-list-error-boundary.tsx";
import { EventList } from "../event-list/event-list.tsx";
import { OfficeErrorBoundary } from "./office-error-boundary.tsx";
import type { OfficeScene } from "./office-scene.ts";
import { startOfficeScene } from "./office-scene.ts";
import styles from "./office-view.module.css";

type MountRenderer = (host: HTMLElement) => Promise<OfficeRenderer>;

const TITLE_BASE = "agent-office";

const CONNECTION_LABEL: Record<OfficeSnapshot["connection"], string> = {
  connecting: "연결 중",
  open: "연결됨",
  reconnecting: "다시 연결 중",
};

/** pixi.js는 여기서 처음 불릴 때만 읽는다 — 테스트(jsdom)는 가짜를 넘겨 읽지 않는다. */
async function mountPixi(host: HTMLElement): Promise<OfficeRenderer> {
  const { mountPixiRenderer } =
    await import("../../lib/render/pixi-renderer.ts");
  return mountPixiRenderer(host);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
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
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  // 렌더러는 처음 받은 것만 쓴다 — 렌더마다 새 함수가 와도 Pixi를 다시 붙이지 않게.
  const mountRef = useRef(props.mountRenderer);
  const [failure, setFailure] = useState<Error | null>(null);
  const { store } = props;

  useEffect(() => {
    const host = hostRef.current;
    const overlayHost = overlayRef.current;
    if (host === null || overlayHost === null) return;
    const controller = new AbortController();
    let scene: OfficeScene | null = null;
    startOfficeScene({
      host,
      overlayHost,
      store,
      mountRenderer: mountRef.current,
      reducedMotion: prefersReducedMotion(),
      now: () => performance.now(),
      document,
      signal: controller.signal,
    }).then(
      (started) => {
        if (controller.signal.aborted) started.destroy();
        else scene = started;
      },
      (error: unknown) => {
        // 마운트 실패(WebGL 없음 등)는 에러 경계가 받게 렌더 중에 다시 던진다.
        if (!controller.signal.aborted) setFailure(asError(error));
      },
    );
    return () => {
      controller.abort();
      scene?.destroy();
    };
  }, [store]);

  if (failure !== null) throw failure;

  return (
    <>
      <p className={styles.connection} role="status">
        {CONNECTION_LABEL[props.connection]}
        {props.badge !== undefined ? ` · ${props.badge}` : ""}
      </p>
      <div className={styles.viewport}>
        <div ref={hostRef} className={styles.stage}>
          <div ref={overlayRef} className={styles.overlay} />
        </div>
      </div>
      <details className={styles.list}>
        <summary>글 목록</summary>
        <EventListErrorBoundary>
          <EventList store={store} />
        </EventListErrorBoundary>
      </details>
    </>
  );
}

export function OfficeView(props: {
  store: OfficeStore;
  mountRenderer?: MountRenderer;
  badge?: string;
}): JSX.Element {
  const snapshot = useSyncExternalStore(
    props.store.subscribe,
    props.store.getSnapshot,
  );

  useEffect(() => {
    document.title = waitingTitle(TITLE_BASE, snapshot.agents);
  }, [snapshot.agents]);

  return (
    <OfficeErrorBoundary store={props.store}>
      <OfficeStage
        store={props.store}
        connection={snapshot.connection}
        mountRenderer={props.mountRenderer ?? mountPixi}
        badge={props.badge}
      />
    </OfficeErrorBoundary>
  );
}
