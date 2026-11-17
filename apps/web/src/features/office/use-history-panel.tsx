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
import { HistoryPanel } from "./history-panel.tsx";
import {
  HISTORY_PANEL_MAX_WIDTH,
  placeHistoryPanel,
} from "./history-placement.ts";
import type { CharacterPick } from "./office-scene.ts";

/** 열린 동안 상대 시간을 다시 그릴 간격(브리프 값 그대로). */
const HISTORY_NOW_INTERVAL_MS = 30_000;
/** 패널 크기를 추정할 때 쓰는 값 — CSS(history-panel.module.css)와 눈대중 맞춘 값이라
 * 정확한 DOM 측정은 아니지만(고정 시그니처의 `HistoryPanel`은 자기 크기를 부모에
 * 알리지 않는다), 자리 계산(`placeHistoryPanel`)이 화면 밖으로 심하게 나가지 않을
 * 만큼은 맞는다. */
const HEADER_HEIGHT_PX = 56;
const LINE_HEIGHT_PX = 20;
const BODY_PADDING_PX = 10;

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
  readonly panel: HistoryPanelState | null;
  readonly onSelect: (pick: CharacterPick | null) => void;
  readonly onClose: () => void;
}

function estimatePanelSize(
  lineCount: number,
  areaWidth: number,
): { width: number; height: number } {
  const width = Math.max(0, Math.min(HISTORY_PANEL_MAX_WIDTH, areaWidth - 16));
  const height =
    HEADER_HEIGHT_PX +
    Math.max(1, lineCount) * LINE_HEIGHT_PX + // 0줄이면 안내 한 줄
    BODY_PADDING_PX;
  return { width, height };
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
    const size = estimatePanelSize(lines.length, areaSize.width);
    return placeHistoryPanel(pick.at, size, areaSize);
  }, [pick, lines.length, areaSize]);

  const panel: HistoryPanelState | null =
    agent === null || pick === null || at === null
      ? null
      : { agent, zone: pick.zone, lines, now, at };

  // 안정적인 레퍼런스로 둔다 — 그렇지 않으면 HistoryPanel의 Esc·밖 누르기 effect가
  // OfficeStage가 다시 그릴 때마다(에이전트 업데이트 등) 리스너를 매번 새로 단다.
  const onClose = useCallback(() => {
    setPick(null);
  }, []);

  return {
    selectedKey: panel === null ? null : panel.agent.key,
    panel,
    onSelect: setPick,
    onClose,
  };
}

/** 두 모드(app·browser) 모두 오버레이 위, 같은 자리에 — `office-view.tsx`의 중복을 줄인다. */
export function historyPanelElement(
  panel: HistoryPanelState | null,
  onClose: () => void,
): JSX.Element | null {
  if (panel === null) return null;
  return (
    <HistoryPanel
      agent={panel.agent}
      zone={panel.zone}
      lines={panel.lines}
      now={panel.now}
      at={panel.at}
      onClose={onClose}
    />
  );
}
