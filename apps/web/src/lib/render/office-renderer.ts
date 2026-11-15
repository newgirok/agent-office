/**
 * 사무실 렌더러 계약 — 장면(`features/office/office-scene.ts`)은 이 모양만 안다.
 * 실제 렌더러는 `lib/render3d/three-renderer.ts`(동적 import)이고, 테스트는
 * 가짜를 넘긴다. 이 파일은 렌더러 구현(three)을 import하지 않는다.
 */

import type { CharacterFrame } from "./director.ts";
import type { ScaleFit } from "./scale.ts";

/** 그리기 루프 — 더한 함수들을 프레임 상한에 맞춰 부른다. */
export interface FrameTicker {
  add(fn: () => void): void;
  start(): void;
  stop(): void;
  readonly started: boolean;
}

export interface OfficeRenderer {
  draw(frames: readonly CharacterFrame[]): void;
  /** 캔버스 CSS 크기는 fit.cssWidth/Height. */
  setScale(fit: ScaleFit): void;
  readonly ticker: FrameTicker;
  destroy(): void;
}
