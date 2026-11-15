import { expect, it, vi } from "vitest";
import { createFrameLoop, MAX_FPS } from "./frame-loop.ts";

/** 가짜 rAF — 대기 중인 콜백을 모아 두고 `flush(time)`으로 한 번 부른다. */
function fakeFrames() {
  const pending = new Map<number, (time: number) => void>();
  let nextId = 1;
  const requestFrame = vi.fn((cb: (time: number) => void) => {
    const id = nextId;
    nextId += 1;
    pending.set(id, cb);
    return id;
  });
  const cancelFrame = vi.fn((id: number) => {
    pending.delete(id);
  });
  function flush(time: number): void {
    const due = [...pending.values()];
    pending.clear();
    for (const cb of due) cb(time);
  }
  return { requestFrame, cancelFrame, flush, pending };
}

/** `intervalMs` 간격 rAF로 `durationMs` 동안 돌리고 더한 함수가 불린 횟수. */
function countCalls(intervalMs: number, durationMs: number): number {
  const frames = fakeFrames();
  const loop = createFrameLoop({ maxFps: MAX_FPS, ...frames });
  let calls = 0;
  loop.add(() => {
    calls += 1;
  });
  loop.start();
  for (let i = 0; i * intervalMs < durationMs; i += 1) {
    frames.flush(i * intervalMs);
  }
  return calls;
}

it("상한은 30fps다", () => {
  expect(MAX_FPS).toBe(30);
});

it("60Hz 화면(16.67ms 간격)에서 1초에 30번(±1) 부른다", () => {
  const calls = countCalls(1000 / 60, 1000);
  expect(Math.abs(calls - 30)).toBeLessThanOrEqual(1);
});

it("144Hz 화면(6.94ms 간격)에서도 1초에 31번 이하로 부른다", () => {
  expect(countCalls(1000 / 144, 1000)).toBeLessThanOrEqual(31);
});

it("stop 뒤에는 rAF를 더 청하지 않고 대기 중인 rAF를 취소한다", () => {
  const frames = fakeFrames();
  const loop = createFrameLoop({ maxFps: MAX_FPS, ...frames });
  loop.start();
  frames.flush(0);
  const waitingId = [...frames.pending.keys()][0];
  const requested = frames.requestFrame.mock.calls.length;

  loop.stop();
  frames.flush(100);

  expect(frames.cancelFrame).toHaveBeenCalledWith(waitingId);
  expect(frames.requestFrame.mock.calls.length).toBe(requested);
  expect(frames.pending.size).toBe(0);
});

it("start를 두 번 불러도 대기 rAF는 하나다", () => {
  const frames = fakeFrames();
  const loop = createFrameLoop({ maxFps: MAX_FPS, ...frames });
  loop.start();
  loop.start();
  expect(frames.pending.size).toBe(1);
  frames.flush(0);
  expect(frames.pending.size).toBe(1);
});

it("started가 start·stop 상태를 따른다", () => {
  const frames = fakeFrames();
  const loop = createFrameLoop({ maxFps: MAX_FPS, ...frames });
  expect(loop.started).toBe(false);
  loop.start();
  expect(loop.started).toBe(true);
  loop.stop();
  expect(loop.started).toBe(false);
});
