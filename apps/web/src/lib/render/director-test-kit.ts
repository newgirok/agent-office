/**
 * 감독 테스트에서 함께 쓰는 도우미 — 행 만들기, 프레임 찾기, 조건까지 틱 돌리기.
 * 테스트 파일만 import한다(앱 코드는 쓰지 않음).
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { Point } from "./office-layout.ts";
import type { CharacterFrame, Director } from "./director.ts";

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

export function frameOf(
  frames: readonly CharacterFrame[],
  key: string,
): CharacterFrame {
  const frame = frames.find((candidate) => candidate.key === key);
  if (frame === undefined) throw new Error(`프레임에 ${key}가 없다`);
  return frame;
}

export function at(frame: CharacterFrame): Point {
  return { x: frame.x, y: frame.y };
}

export function manhattan(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function isWalking(frame: CharacterFrame): boolean {
  return frame.pose.startsWith("walk-");
}

export interface TickResult {
  readonly now: number;
  readonly frames: readonly CharacterFrame[];
}

/** `from + step`부터 `step` 간격으로 tick해 조건이 처음 맞는 시각을 돌려준다. */
export function tickUntil(
  director: Director,
  from: number,
  done: (frames: readonly CharacterFrame[]) => boolean,
  step = 50,
  limitMs = 30_000,
): TickResult {
  for (let now = from + step; now <= from + limitMs; now += step) {
    const frames = director.tick(now);
    if (done(frames)) return { now, frames };
  }
  throw new Error(`${limitMs}ms 안에 조건이 맞지 않았다`);
}
