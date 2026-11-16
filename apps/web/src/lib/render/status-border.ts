/**
 * 오버레이 테두리 폭 — `overlay.module.css`의 `.tag` 기본 테두리(1px)와 상태
 * (`.waiting`·`.failed`·`.done`) 테두리(2px). 말풍선 폭 재기(`text-measure.ts`)·
 * 말풍선 겹침 높이(`bubble-layout.ts`)·이름표 글 칸(`overlay-label-fit.ts`)이 함께
 * 쓴다. 값은 `overlay-css.test.ts`가 CSS와 묶는다.
 */

import type { Status } from "@agent-office/shared/screen";

/** `.tag`의 `border: 1px solid …`. */
export const TAG_BORDER_PX = 1;
/** `.waiting`·`.failed`·`.done`의 위·오른쪽·아래 테두리. */
export const STATUS_BORDER_PX = 2;

const THICK: ReadonlySet<Status> = new Set(["waiting", "failed", "done"]);

/** 상태 규칙이 있으면 2px, 없으면(일하는 중·쉼) `.tag` 기본 1px. */
export function statusBorderPx(status: Status): number {
  return THICK.has(status) ? STATUS_BORDER_PX : TAG_BORDER_PX;
}
