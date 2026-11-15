/**
 * 그리기 루프 — rAF마다 깨어나되, 마지막 실행에서 `1000 / maxFps − 1`ms가
 * 지났을 때만 더한 함수들을 부른다(1ms 여유 — 60Hz 화면에서 정확히 30번).
 * rAF는 주입받아 jsdom에서 시각을 흉내 내 테스트한다.
 */

import type { FrameTicker } from "../render/office-renderer.ts";

export const MAX_FPS = 30;

export function createFrameLoop(options: {
  maxFps: number;
  requestFrame: (cb: (time: number) => void) => number;
  cancelFrame: (id: number) => void;
}): FrameTicker {
  const { requestFrame, cancelFrame } = options;
  const minGap = 1000 / options.maxFps - 1;
  const fns: (() => void)[] = [];
  let pending: number | null = null;
  let last = Number.NEGATIVE_INFINITY;

  function onFrame(time: number): void {
    // 다음 rAF를 먼저 청한다 — 더한 함수가 stop을 부르면 이 rAF가 취소된다.
    pending = requestFrame(onFrame);
    if (time - last < minGap) return;
    last = time;
    for (const fn of fns) fn();
  }

  return {
    add(fn) {
      fns.push(fn);
    },
    start() {
      if (pending !== null) return;
      pending = requestFrame(onFrame);
    },
    stop() {
      if (pending === null) return;
      cancelFrame(pending);
      pending = null;
    },
    get started() {
      return pending !== null;
    },
  };
}
