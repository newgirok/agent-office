/**
 * 장면·화면 테스트 도우미 — 가짜 렌더러(ticker 흉내)와 손으로 바꾸는 스토어.
 * 테스트 파일만 import한다.
 */

import { vi, type Mock } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import type {
  OfficeSnapshot,
  OfficeStore,
} from "../../lib/office/office-store.ts";
import type { CharacterFrame } from "../../lib/render/director.ts";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import type { OfficeBoard } from "../../lib/render/team-seating.ts";
import type { ViewFit } from "../../lib/render/view-fit.ts";

export interface FakeRenderer {
  readonly renderer: OfficeRenderer;
  readonly draw: Mock<(frames: readonly CharacterFrame[], now: number) => void>;
  readonly setBoard: Mock<(board: OfficeBoard) => void>;
  readonly setViewport: Mock<(fit: ViewFit, dpr: number) => void>;
  readonly start: Mock<() => void>;
  readonly stop: Mock<() => void>;
  readonly destroy: Mock<() => void>;
  readonly callbacks: (() => void)[];
  /** ticker가 한 번 돈 것처럼 콜백을 모두 부른다. */
  fire(): void;
}

export function fakeRenderer(): FakeRenderer {
  const callbacks: (() => void)[] = [];
  let started = true;
  const draw =
    vi.fn<(frames: readonly CharacterFrame[], now: number) => void>();
  const setBoard = vi.fn<(board: OfficeBoard) => void>();
  const setViewport = vi.fn<(fit: ViewFit, dpr: number) => void>();
  const start = vi.fn<() => void>(() => {
    started = true;
  });
  const stop = vi.fn<() => void>(() => {
    started = false;
  });
  const destroy = vi.fn<() => void>();
  const renderer: OfficeRenderer = {
    draw,
    setBoard,
    setViewport,
    ticker: {
      add: (fn) => {
        callbacks.push(fn);
      },
      start,
      stop,
      get started() {
        return started;
      },
    },
    destroy,
  };
  return {
    renderer,
    draw,
    setBoard,
    setViewport,
    start,
    stop,
    destroy,
    callbacks,
    fire: () => {
      for (const fn of callbacks) fn();
    },
  };
}

export interface ManualStore extends OfficeStore {
  set(next: OfficeSnapshot): void;
  readonly listenerCount: () => number;
}

export function manualStore(initial: OfficeSnapshot): ManualStore {
  const listeners = new Set<() => void>();
  let snapshot = initial;
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    set: (next) => {
      snapshot = next;
      for (const listener of listeners) listener();
    },
    listenerCount: () => listeners.size,
  };
}

export function agent(key: string, over: Partial<AgentView> = {}): AgentView {
  return {
    key,
    sessionId: key,
    agentId: null,
    agentType: null,
    folder: "app",
    branch: null,
    status: "working",
    waitingReason: null,
    activity: "edit",
    bubble: "",
    updatedAt: 0,
    latencyMs: null,
    ...over,
  };
}
