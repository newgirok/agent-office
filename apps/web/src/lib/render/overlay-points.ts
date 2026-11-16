/**
 * 오버레이 기준점 — 3D 위치(머리 위·발)를 사무실 영역 CSS px로 투영한다(설계 §5.4).
 * 모두 정수로 반올림해 가만히 있는 캐릭터는 매 틱 같은 값 → DOM 쓰기 0. 렌더러(three)를
 * 모른다 — 높이는 `world-heights.ts` 값. 팻말 글은 3D 판 텍스처라 기준점이 없다.
 */

import type { CharacterFrame } from "./director.ts";
import { isSeatedPose } from "./frame-kinds.ts";
import type { Point } from "./office-layout.ts";
import { worldOf, type ScreenPoint, type ViewFit } from "./view-fit.ts";
import {
  DESK_SEAT_HEIGHT,
  HEAD_HEIGHT_SEATED,
  HEAD_HEIGHT_STANDING,
  SOFA_SEAT_HEIGHT,
} from "./world-heights.ts";

function project(fit: ViewFit, p: Point, height: number): ScreenPoint {
  const at = fit.project(worldOf(p, height));
  return { x: Math.round(at.x), y: Math.round(at.y) };
}

/** 소파 머리 — 앉은 클립은 몸 기준점을 좌판에 두므로 책상 의자와의 좌판 차만큼 낮다. */
const HEAD_HEIGHT_SOFA =
  SOFA_SEAT_HEIGHT + (HEAD_HEIGHT_SEATED - DESK_SEAT_HEIGHT);

function headHeight(f: CharacterFrame): number {
  if (f.pose === "sofa-rest") return HEAD_HEIGHT_SOFA;
  return isSeatedPose(f.pose) ? HEAD_HEIGHT_SEATED : HEAD_HEIGHT_STANDING;
}

/** 머리 위 점 — 머리 위 아이콘 아래끝·말풍선 기준. */
export function headPoint(f: CharacterFrame, fit: ViewFit): ScreenPoint {
  return project(fit, f, headHeight(f));
}

/** 발 점(바닥) — 이름표·역할 아이콘 기준. */
export function footPoint(f: CharacterFrame, fit: ViewFit): ScreenPoint {
  return project(fit, f, 0);
}
