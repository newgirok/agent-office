/**
 * 사무실 장면 묶기 — 설계 §5.7·§6·§7, 프론트엔드 규칙(렌더 루프는 하나).
 *
 * 스토어 → 감독(`director.setAgents`) → ticker마다 `director.tick(now())` →
 * 렌더러 `setBoard`(팻말 판)·`draw` + 말풍선 오버레이 `update`. 탭이 숨으면 ticker를 멈추고,
 * host 부모(사무실 영역) 크기나 dpr(화면 배율)이 바뀌면 방 전체가 꽉 차게
 * 다시 맞춘다(`fitView`). React 밖의 명령형 모듈이라 jsdom에서 가짜
 * 렌더러로 테스트한다.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { OfficeStore } from "../../lib/office/office-store.ts";
import type { HiddenTeams } from "../../lib/office/office-summary.ts";
import { NO_HIDDEN_TEAMS } from "../../lib/office/office-summary.ts";
import { pickCharacter } from "../../lib/render/character-pick.ts";
import type { CharacterFrame } from "../../lib/render/director.ts";
import { createDirector } from "../../lib/render/director.ts";
import { createOverlay } from "../../lib/render/overlay.ts";
import { headPoint } from "../../lib/render/overlay-points.ts";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import { zoneOfDesk } from "../../lib/render/team-colors.ts";
import {
  fitView,
  type ScreenPoint,
  type ViewFit,
} from "../../lib/render/view-fit.ts";

/** 누른(또는 Enter·Space로 고른) 캐릭터 — 기록 창(Task B3)이 어디·누구를 열지 안다. */
export interface CharacterPick {
  readonly key: string;
  readonly at: ScreenPoint;
  readonly zone: number | null;
}

export interface OfficeScene {
  destroy(): void;
  /** 기록 창이 연 에이전트의 이름표에 선택 테두리 — `null`이면 지운다. */
  setSelected(key: string | null): void;
}

export interface OfficeSceneOptions {
  /** 캔버스를 붙일 곳. 그 부모가 크기를 정하는 사무실 영역이다. */
  host: HTMLElement;
  /** 말풍선·이름표를 둘 곳 — 캔버스 왼쪽 위와 같은 기준점. */
  overlayHost: HTMLElement;
  store: OfficeStore;
  mountRenderer: (host: HTMLElement) => Promise<OfficeRenderer>;
  reducedMotion: boolean;
  now: () => number;
  document: Document;
  /** 앱 모드(Electron)에서만 있음 — `onVisibility(false)`도 탭 hidden처럼 ticker를 멈춘다. */
  bridge?: AgentOfficeBridge;
  /** 마운트가 끝나기 전에 취소되면 끝난 렌더러를 바로 치우고 아무것도 붙이지 않는다. */
  signal?: AbortSignal;
  /** 숨은 팀 수·기다림 여부 — 보드 값이 바뀔 때만(제목 띠 칩용). */
  onHiddenTeams?: (hidden: HiddenTeams) => void;
  /** 이름표·캐릭터 몸을 눌렀을 때(기록 창을 여닫는 일은 호출하는 쪽이 한다). */
  onSelect?: (pick: CharacterPick | null) => void;
}

const NOOP_SCENE: OfficeScene = { destroy: () => {}, setSelected: () => {} };

/**
 * 스토어는 소켓이 열릴 때 처음과 **같은** 빈 배열로 "연결됨"만 알리고, 그 뒤
 * 서버 `snapshot`을 새 배열로 보낸다. 감독은 첫 `setAgents`의 캐릭터를 걷지 않고
 * 자리에 바로 놓으므로, 그 첫 호출이 실제 서버 목록이 되게 시작 때 배열을 기억해
 * 두고 다른 배열이 올 때부터 넘긴다(이미 행이 있으면 서버에서 온 것이라 바로 넘김).
 * 한계: 장면 시작 전에 스토어가 이미 빈 서버 snapshot을 받아 둔 경우, 처음 나타나는
 * 에이전트는 문을 거치지 않고 자리에 바로 놓인다(지금 App 구조에선 생기지 않음).
 */
function agentFeed(
  initial: readonly AgentView[],
  setAgents: (agents: readonly AgentView[]) => void,
): (agents: readonly AgentView[]) => void {
  let last: readonly AgentView[] | null = null;
  return (agents) => {
    if (agents === last) return;
    if (last === null && agents === initial && agents.length === 0) return;
    last = agents;
    setAgents(agents);
  };
}

function watchSize(viewport: HTMLElement, onResize: () => void): () => void {
  const view = viewport.ownerDocument.defaultView;
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => onResize());
    observer.observe(viewport);
    return () => observer.disconnect();
  }
  view?.addEventListener("resize", onResize);
  return () => view?.removeEventListener("resize", onResize);
}

/**
 * dpr(화면 배율) 변화 감지 — `devicePixelRatio`엔 변화 이벤트가 없어
 * `matchMedia`로 지금 dpr에 걸어 두고, 어긋나면(=dpr이 바뀜) 다시 맞추고
 * 새 dpr로 다시 건다.
 */
function watchDpr(view: Window | null, onChange: () => void): () => void {
  if (view === null || typeof view.matchMedia !== "function") {
    return () => {};
  }
  const win = view;
  let mql: MediaQueryList | null = null;
  function handleChange(): void {
    mql?.removeEventListener("change", handleChange);
    onChange();
    subscribe();
  }
  function subscribe(): void {
    const dpr = win.devicePixelRatio || 1;
    mql = win.matchMedia(`(resolution: ${dpr}dppx)`);
    mql.addEventListener("change", handleChange);
  }
  subscribe();
  return () => mql?.removeEventListener("change", handleChange);
}

export async function startOfficeScene(
  options: OfficeSceneOptions,
): Promise<OfficeScene> {
  const { host, store, signal } = options;
  const initialAgents = store.getSnapshot().agents;
  const renderer = await options.mountRenderer(host);
  if (signal?.aborted === true) {
    renderer.destroy();
    return NOOP_SCENE;
  }

  // 붙인 것을 푸는 일 — 붙인 순서의 거꾸로, 렌더러가 맨 마지막. 한 번만 돈다.
  const cleanups: (() => void)[] = [() => renderer.destroy()];
  function teardown(): void {
    for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  }

  let attached: Attached;
  try {
    attached = attach(options, renderer, initialAgents, cleanups);
  } catch (error) {
    // 시작 단계가 던지면 구독·리스너·ticker가 남지 않게 모두 풀고 다시 던진다.
    teardown();
    throw error;
  }
  return {
    destroy: teardown,
    setSelected: (key) => attached.setSelected(key),
  };
}

interface Attached {
  setSelected(key: string | null): void;
}

/** 감독·오버레이·구독·배율·ticker·탭 숨김·누르기를 붙이고, 풀 일을 `cleanups`에 쌓는다. */
function attach(
  options: OfficeSceneOptions,
  renderer: OfficeRenderer,
  initialAgents: readonly AgentView[],
  cleanups: (() => void)[],
): Attached {
  const {
    host,
    overlayHost,
    store,
    document: doc,
    bridge,
    onHiddenTeams,
    onSelect,
  } = options;
  const director = createDirector({
    now: options.now(),
    reducedMotion: options.reducedMotion,
  });
  const overlay = createOverlay(overlayHost);
  cleanups.push(() => overlay.destroy());
  const viewport = host.parentElement ?? host;
  const view = viewport.ownerDocument.defaultView;
  /** 지금 화면 맞춤 — 오버레이가 3D 기준점을 같은 투영으로 CSS px에 옮긴다. */
  let fit: ViewFit = fitView(viewport.clientWidth, viewport.clientHeight);
  let frames: readonly CharacterFrame[] = [];
  let reported = false;
  let lastHidden: HiddenTeams = NO_HIDDEN_TEAMS;

  const feed = agentFeed(initialAgents, (agents) => director.setAgents(agents));
  cleanups.push(store.subscribe(() => feed(store.getSnapshot().agents)));
  feed(store.getSnapshot().agents);

  function resize(): void {
    const rawDpr = view?.devicePixelRatio ?? 1;
    const dpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
    fit = fitView(viewport.clientWidth, viewport.clientHeight);
    renderer.setViewport(fit, dpr);
    overlay.update(frames, fit);
  }
  cleanups.push(watchSize(viewport, resize));
  cleanups.push(watchDpr(view, resize));
  resize();

  renderer.ticker.add(() => {
    try {
      frames = director.tick(options.now());
      const board = director.board();
      renderer.setBoard(board);
      renderer.draw(frames, options.now());
      overlay.update(frames, fit);
      if (onHiddenTeams !== undefined) {
        const hidden: HiddenTeams = {
          count: board.hiddenTeams,
          waiting: board.hiddenTeamsWaiting,
        };
        if (
          hidden.count !== lastHidden.count ||
          hidden.waiting !== lastHidden.waiting
        ) {
          lastHidden = hidden;
          onHiddenTeams(hidden);
        }
      }
    } catch {
      // 그리는 경로는 던지지 않는다 — 이 프레임만 건너뛴다. 글(말풍선 등)이
      // 섞일 수 있는 오류 내용은 남기지 않고, 같은 줄이 프레임마다 쌓이지 않게 한 번만.
      if (!reported) {
        reported = true;
        console.error("사무실 한 프레임을 그리지 못해 건너뜀");
      }
    }
  });

  // 숨김 신호 둘 다(탭 hidden·브리지 onVisibility(false)) — 어느 쪽이든 숨김이면 멈춘다.
  let bridgeHidden = false;
  function updateVisibility(): void {
    if (doc.hidden || bridgeHidden) renderer.ticker.stop();
    else renderer.ticker.start();
  }
  doc.addEventListener("visibilitychange", updateVisibility);
  cleanups.push(() =>
    doc.removeEventListener("visibilitychange", updateVisibility),
  );
  if (bridge !== undefined) {
    const unsubscribe = bridge.onVisibility((visible) => {
      bridgeHidden = !visible;
      updateVisibility();
    });
    cleanups.push(unsubscribe);
  }
  updateVisibility();

  /** 누른 캐릭터를 찾는다 — 이름표 버튼(`data-agent-key`)이면 그 key, 아니면
   * 몸 판정(`pickCharacter`)을 화면 좌표(`offsetX`·`offsetY`)로. */
  function pickFrom(event: MouseEvent): CharacterPick | null {
    const target = event.target;
    const tag =
      target instanceof Element ? target.closest("[data-agent-key]") : null;
    const key =
      tag !== null
        ? tag.getAttribute("data-agent-key")
        : pickCharacter(frames, fit, event.offsetX, event.offsetY);
    const f = key === null ? undefined : frames.find((fr) => fr.key === key);
    if (f === undefined) return null;
    return { key: f.key, at: headPoint(f, fit), zone: zoneOfDesk(f.deskId) };
  }

  function handleClick(event: MouseEvent): void {
    if (onSelect !== undefined) onSelect(pickFrom(event));
  }
  host.addEventListener("click", handleClick);
  cleanups.push(() => host.removeEventListener("click", handleClick));

  return {
    setSelected: (key) => overlay.setSelected(key),
  };
}
