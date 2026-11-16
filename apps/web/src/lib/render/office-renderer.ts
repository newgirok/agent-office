/**
 * 사무실 렌더러 계약 — 장면(`features/office/office-scene.ts`)은 이 모양만 안다.
 * 실제 렌더러는 `lib/render3d/three-renderer.ts`(동적 import)이고, 테스트는
 * 가짜를 넘긴다. 이 파일은 렌더러 구현(three)을 import하지 않는다.
 */

import type { CharacterFrame } from "./director.ts";
import type { OfficeBoard } from "./team-seating.ts";
import type { ViewFit } from "./view-fit.ts";

/** 그리기 루프 — 더한 함수들을 프레임 상한에 맞춰 부른다. */
export interface FrameTicker {
  add(fn: () => void): void;
  start(): void;
  stop(): void;
  readonly started: boolean;
}

export interface OfficeRenderer {
  /** `now`(ms)은 장면 시계 — 렌더러가 지난 그리기와의 차로 애니메이션을 흘린다. */
  draw(frames: readonly CharacterFrame[], now: number): void;
  /** 팀 팻말·`+N`·`+N팀` 판 — 판 앞면 글 텍스처(바뀐 것만 다시 그림). `draw` 앞에 부른다. */
  setBoard(board: OfficeBoard): void;
  /** 캔버스 CSS 크기는 fit.cssWidth/Height, 카메라는 fit 구도. dpr은 화면 배율(정상 값). */
  setViewport(fit: ViewFit, dpr: number): void;
  readonly ticker: FrameTicker;
  destroy(): void;
}
