/**
 * 기록 창 상태 묶기 — Task B3. `office-view.tsx`에서 떼어 둔다(250줄 관행, `office-pick.ts`와
 * 같은 이유). 누른 에이전트(`CharacterPick`)·그 최근 기록(B1 `createAgentHistory`)·창 자리
 * (`placeHistoryPanel`)를 한 곳에서 관리하고, 선택된 key가 snapshot에서 사라지면(agents에
 * 없어지면) `panel`이 `null`이 되어 창이 저절로 닫힌다.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
  type RefObject,
} from "react";
import type { AgentView } from "@agent-office/shared/screen";
import { createAgentHistory } from "../../lib/office/agent-history.ts";
import type {
  AgentHistory,
  HistoryLine,
} from "../../lib/office/agent-history.ts";
import type { OfficeStore } from "../../lib/office/office-store.ts";
import type { ScreenPoint } from "../../lib/render/view-fit.ts";
import { HistoryPanel, type PanelSize } from "./history-panel.tsx";
import { placeHistoryPanel } from "./history-placement.ts";
import type { CharacterPick } from "./office-scene.ts";

/** 열린 동안 상대 시간을 다시 그릴 간격(브리프 값 그대로). */
const HISTORY_NOW_INTERVAL_MS = 30_000;

const EMPTY_LINES: readonly HistoryLine[] = [];
const EMPTY_HISTORY: ReadonlyMap<string, readonly HistoryLine[]> = new Map();
const NOOP_SUBSCRIBE = (): (() => void) => () => {};
const GET_EMPTY_HISTORY = (): ReadonlyMap<string, readonly HistoryLine[]> =>
  EMPTY_HISTORY;

export interface HistoryPanelState {
  readonly agent: AgentView;
  readonly zone: number | null;
  readonly lines: readonly HistoryLine[];
  readonly now: number;
  readonly at: ScreenPoint;
}

export interface HistoryPanelController {
  readonly selectedKey: string | null;
  /** `selectedKey`를 ref로도 들고 있는다 — 장면이 비동기로 다시 마운트될 때
   * (`office-view.tsx`) effect 밖에서도 마운트가 끝난 시점의 최신 값을 읽게. */
  readonly selectedKeyRef: { readonly current: string | null };
  readonly panel: HistoryPanelState | null;
  readonly onSelect: (pick: CharacterPick | null) => void;
  readonly onClose: () => void;
  /** 창이 배치된 뒤 잰 실제 크기 — 이 크기로 자리를 다시 정한다. */
  readonly onPanelSize: (size: PanelSize) => void;
}

/** `ref`가 가리키는 요소의 CSS 크기 — 사무실 영역 크기가 바뀌면(`ResizeObserver`) 다시 잰다. */
function useElementSize(ref: RefObject<HTMLElement | null>): {
  width: number;
  height: number;
} {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    function read(): void {
      if (el === null) return;
      setSize({ width: el.clientWidth, height: el.clientHeight });
    }
    read();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export function useHistoryPanel(
  store: OfficeStore,
  agents: readonly AgentView[],
  stageRef: RefObject<HTMLElement | null>,
): HistoryPanelController {
  const [pick, setPick] = useState<CharacterPick | null>(null);
  const [history, setHistory] = useState<AgentHistory | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // 창의 실제 크기(줄바꿈·max-height까지 반영) — 창이 배치된 뒤 HistoryPanel이 재서 알린다.
  // 처음 한 번은 아직 모르는 값으로 그리지만, 재는 곳이 layout effect라 그리기 전에 다시 맞춘다.
  const [panelSize, setPanelSize] = useState<PanelSize>({
    width: 0,
    height: 0,
  });
  const areaSize = useElementSize(stageRef);

  // 에이전트 기록 — store를 구독하는 React 밖 모듈이라 effect에서 만들고 destroy한다
  // (StrictMode 이중 effect에서도 새로 만든 뒤 바로 지우고 다시 만들어 안전하다).
  useEffect(() => {
    const created = createAgentHistory(store);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 만든 구독 핸들 자체를 들고 있어야 아래 useSyncExternalStore가 쓴다(다른 effect로 떼어낼 수 없다).
    setHistory(created);
    return () => {
      created.destroy();
    };
  }, [store]);

  const historyMap = useSyncExternalStore(
    history?.subscribe ?? NOOP_SUBSCRIBE,
    history?.getSnapshot ?? GET_EMPTY_HISTORY,
  );

  // 선택된 key가 snapshot(agents)에서 사라지면 agent가 null이 된다. 렌더 중에 바로
  // pick 자체도 비운다(React 공식 패턴 — "렌더 중 state 조정") — 그래야 같은 key가
  // 나중에 다시 나타나도(세션 재개 등) 누르지 않은 이상 패널이 저절로 다시 열리지 않는다.
  // 다음 렌더에서는 pick이 이미 null이라 이 분기를 다시 타지 않는다(무한 루프 없음).
  const agent =
    pick === null ? null : (agents.find((a) => a.key === pick.key) ?? null);
  if (pick !== null && agent === null) {
    setPick(null);
  }

  // 열릴 때 한 번, 그 뒤 30초마다 벽시계를 다시 읽는다. microtask로 미뤄 "effect 본문에서
  // 바로 setState" 모양을 피한다(react-hooks/set-state-in-effect) — 그래도 한 틱 안에
  // 끝나 체감 지연은 없다.
  useEffect(() => {
    if (agent === null) return;
    queueMicrotask(() => {
      setNow(Date.now());
    });
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, HISTORY_NOW_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [agent]);

  const lines =
    agent === null ? EMPTY_LINES : (historyMap.get(agent.key) ?? EMPTY_LINES);

  const at = useMemo(() => {
    if (pick === null) return null;
    return placeHistoryPanel(pick.at, panelSize, areaSize);
  }, [pick, panelSize, areaSize]);

  const panel: HistoryPanelState | null =
    agent === null || pick === null || at === null
      ? null
      : { agent, zone: pick.zone, lines, now, at };
  const selectedKey = panel === null ? null : panel.agent.key;

  // 마운트 effect(office-view.tsx)의 의존성 배열에 selectedKey를 넣으면 선택이
  // 바뀔 때마다 장면을 다시 만들게 된다 — 그 effect가 끝나는 시점에 읽을 최신 값을
  // ref로 따로 들고 있는다.
  const selectedKeyRef = useRef(selectedKey);
  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  // 안정적인 레퍼런스로 둔다 — 그렇지 않으면 HistoryPanel의 Esc·밖 누르기 effect가
  // OfficeStage가 다시 그릴 때마다(에이전트 업데이트 등) 리스너를 매번 새로 단다.
  const onClose = useCallback(() => {
    setPick(null);
  }, []);

  const onPanelSize = useCallback((next: PanelSize) => {
    setPanelSize((prev) =>
      prev.width === next.width && prev.height === next.height ? prev : next,
    );
  }, []);

  return {
    selectedKey,
    selectedKeyRef,
    panel,
    onSelect: setPick,
    onClose,
    onPanelSize,
  };
}

/** 두 모드(app·browser) 모두 오버레이 위, 같은 자리에 — `office-view.tsx`의 중복을 줄인다.
 * `key`로 에이전트가 바뀌면 새 창으로 그린다 — 포커스 복귀 대상이 지금 창을 연 이름표가 되게. */
export function historyPanelElement(
  controller: HistoryPanelController,
): JSX.Element | null {
  const { panel, onClose, onPanelSize } = controller;
  if (panel === null) return null;
  return (
    <HistoryPanel
      key={panel.agent.key}
      agent={panel.agent}
      zone={panel.zone}
      lines={panel.lines}
      now={panel.now}
      at={panel.at}
      onClose={onClose}
      onSize={onPanelSize}
    />
  );
}
