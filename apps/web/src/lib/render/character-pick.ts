/**
 * 캐릭터 몸 누르기 판정 — 설계 §3.2. 이름표 버튼이 아닌 몸을 눌렀을 때 쓴다
 * (작은 창은 이름표가 숨어 이 판정만 쓴다). three `Raycaster` 없이, 오버레이와
 * 같은 화면 투영(`overlay-points.ts`)으로 머리 점~발 점을 세로 변, 폭은 고정
 * 논리 px 상자로 어림잡는다. 발 점이 겹치면 발 y가 큰(화면 앞) 쪽을 고른다.
 */

import type { CharacterFrame } from "./director.ts";
import { footPoint, headPoint } from "./overlay-points.ts";
import type { ViewFit } from "./view-fit.ts";

/** 몸 상자 폭(논리 px) — `fit.logicalScale`을 곱해서 쓴다. */
const HIT_WIDTH_LOGICAL = 12;

/** 화면 CSS px `(x, y)`가 들어간 캐릭터의 key, 없으면 `null`. `visible: false`는 무시. */
export function pickCharacter(
  frames: readonly CharacterFrame[],
  fit: ViewFit,
  x: number,
  y: number,
): string | null {
  const halfWidth = (HIT_WIDTH_LOGICAL * fit.logicalScale) / 2;
  let best: { key: string; footY: number } | null = null;
  for (const f of frames) {
    if (!f.visible) continue;
    const foot = footPoint(f, fit);
    if (x < foot.x - halfWidth || x > foot.x + halfWidth) continue;
    const head = headPoint(f, fit);
    if (y < head.y || y > foot.y) continue;
    if (best === null || foot.y > best.footY)
      best = { key: f.key, footY: foot.y };
  }
  return best?.key ?? null;
}
