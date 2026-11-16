/**
 * 이름표 글 줄임 — `overlay.ts`가 CSS `max-width`로 쓰는 칸 폭에서
 * `overlay.module.css`의 `.tag` 테두리·`.label` 패딩을 뺀 실제 글 칸에 맞춰
 * `middleEllipsis`로 가운데를 줄인다. 리드 브랜치 꼬리처럼 앞·뒤를 함께 남겨야
 * 구분이 되는 글은 CSS 끝 말줄임(`.oneLine`)만으로 두면 구분이 사라지므로, 칸
 * 폭을 실제로 재서 맞춘다(CSS 말줄임은 그 뒤에도 안전망으로 남는다). 글이나 칸
 * 폭이 지난 호출과 같으면 다시 안 재고 그대로 돌려준다(키별 캐시 — 매 틱
 * 레이아웃 읽기 금지, S5 전역 제약). 리뷰에서 지적된 걱정(Task 14 fix round 1)을
 * 고치려고 새로 뺐다.
 */

import { middleEllipsis } from "./middle-ellipsis.ts";

/** `overlay.module.css` `.tag` 테두리(기본 1px, `.label`만 왼쪽 3px) + `.label`
 * 패딩(0 4px) 좌우 합 — `box-sizing: border-box`인 칸 폭(maxWidth)에서 이 값을
 * 빼면 글이 실제로 들어갈 칸 폭. */
export const LABEL_BOX_INSET_PX = 3 + 1 + 4 + 4;

interface Fit {
  readonly label: string;
  readonly boxWidthPx: number;
  readonly text: string;
}

export interface LabelFitter {
  /** key의 이름표 글을 칸 폭(`maxWidth`, CSS px)에 맞춰 줄인다. */
  fit(key: string, label: string, boxWidthPx: number): string;
  /** key가 사라지면 캐시도 지운다(overlay.ts가 entry를 지울 때 함께 부른다). */
  release(key: string): void;
}

export function createLabelFitter(
  measure: (text: string) => number,
): LabelFitter {
  const cache = new Map<string, Fit>();
  return {
    fit(key, label, boxWidthPx) {
      const prev = cache.get(key);
      if (
        prev !== undefined &&
        prev.label === label &&
        prev.boxWidthPx === boxWidthPx
      ) {
        return prev.text;
      }
      const contentWidth = boxWidthPx - LABEL_BOX_INSET_PX;
      const text = middleEllipsis(label, contentWidth, measure);
      cache.set(key, { label, boxWidthPx, text });
      return text;
    },
    release(key) {
      cache.delete(key);
    },
  };
}
