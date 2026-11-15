/**
 * 재생 테스트 장치 — 가짜 소켓으로 `createOfficeStore`에 `ScreenMessage` 열을
 * 시각대로 넣고, 스토어가 바뀔 때마다 감독에 넘기며 `STEP_MS`마다 tick한다.
 * `replay.test.ts`만 쓴다.
 */

import type {
  AgentView,
  ScreenMessage,
} from "@agent-office/shared/screen";
import { createOfficeStore } from "../office/office-store.ts";
import type { CharacterFrame } from "./director.ts";
import { createDirector } from "./director.ts";

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  readonly url: string;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  close(): void {
    this.onclose?.();
  }
}

export interface Step {
  readonly at: number;
  readonly message: ScreenMessage;
}

export interface Sample {
  readonly now: number;
  readonly frames: readonly CharacterFrame[];
}

const STEP_MS = 25;

export function replay(steps: readonly Step[], endMs: number): Sample[] {
  FakeWebSocket.instances = [];
  const store = createOfficeStore({
    url: "ws://127.0.0.1:4280/ws",
    WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    schedule: () => () => {},
  });
  // 쉬기(설계 §3.7)는 실제 시계를 보는데, 재생 열의 updatedAt은 재생 시각
  // (최대 몇 초)이라 얼어붙은 가짜 시계로 10분 경계를 건너지 않게 한다.
  const director = createDirector({
    now: 0,
    reducedMotion: false,
    wallClock: () => 0,
  });
  const initial = store.getSnapshot().agents;
  store.subscribe(() => {
    const { agents } = store.getSnapshot();
    // 연결된 순간(onopen)은 아직 snapshot 전의 빈 목록 — 첫 snapshot부터 넘긴다.
    if (agents !== initial) director.setAgents(agents);
  });
  const socket = FakeWebSocket.instances.at(-1);
  if (socket === undefined) throw new Error("소켓이 없다");
  socket.onopen?.();

  const queue = [...steps];
  const samples: Sample[] = [];
  for (let now = 0; now <= endMs; now += STEP_MS) {
    while (queue[0] !== undefined && queue[0].at <= now) {
      const step = queue.shift();
      socket.onmessage?.({ data: JSON.stringify(step?.message) });
    }
    samples.push({ now, frames: director.tick(now) });
  }
  return samples;
}

export function snapshot(...agents: AgentView[]): Step {
  return { at: 0, message: { type: "snapshot", agents } };
}

export function upsert(time: number, row: AgentView): Step {
  return {
    at: time,
    message: { type: "upsert", agent: { ...row, updatedAt: time } },
  };
}

export function frameAt(samples: readonly Sample[], key: string, now: number) {
  const frame = samples
    .find((sample) => sample.now === now)
    ?.frames.find((candidate) => candidate.key === key);
  if (frame === undefined) throw new Error(`${now}ms에 ${key}가 없다`);
  return frame;
}

/** 자세가 바뀐 차례(걷기 4방향은 "walk" 하나로) — 깜빡임이 있으면 길어진다. */
export function poseRuns(samples: readonly Sample[], key: string): string[] {
  const runs: string[] = [];
  for (const sample of samples) {
    const frame = sample.frames.find((candidate) => candidate.key === key);
    if (frame === undefined) continue;
    const pose = frame.pose.startsWith("walk-") ? "walk" : frame.pose;
    if (runs.at(-1) !== pose) runs.push(pose);
  }
  return runs;
}

/** `pose`가 처음 보인 시각과 그 모습이 끝난 시각. */
export function span(samples: readonly Sample[], key: string, pose: string) {
  const showing = (sample: Sample) =>
    sample.frames.some((frame) => frame.key === key && frame.pose === pose);
  const start = samples.findIndex(showing);
  const end = samples.findIndex((sample, i) => i > start && !showing(sample));
  return { from: samples[start]?.now ?? -1, to: samples[end]?.now ?? -1 };
}
