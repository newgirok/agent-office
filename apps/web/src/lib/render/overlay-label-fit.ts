/**
 * 이름표 글 줄임 — `overlay.ts`가 CSS `max-width`로 쓰는 칸 폭에서
 * `overlay.module.css`의 테두리·`.label` 패딩을 뺀 실제 글 칸에 맞춰
 * `middleEllipsis`로 가운데를 줄인다. 리드 브랜치 꼬리처럼 앞·뒤를 함께 남겨야
 * 구분이 되는 글은 CSS 끝 말줄임(`.oneLine`)만으로 두면 구분이 사라지므로, 칸
 * 폭을 실제로 재서 맞춘다(CSS 말줄임은 그 뒤에도 안전망으로 남는다). 상태에 따라
 * 글꼴(`.waiting`은 굵게)과 오른쪽 테두리(상태 규칙은 2px)가 달라 상태를 함께
 * 받는다. 글·칸 폭·글꼴·여백이 지난 호출과 같으면 다시 안 재고 그대로 돌려준다
 * (키별 캐시 — 매 틱 레이아웃 읽기 금지, S5 전역 제약). 값은 `overlay-css.test.ts`가
 * CSS와 묶는다.
 *
 * `fallback`(리드 브랜치 꼬리의 "리드 N" — `lead-label.ts`): 줄인 글에서 `…`를 뺀
 * grapheme 수가 `FALLBACK_MIN_CHARS` 미만이면(칸이 좁아 꼬리가 거의 안 남으면)
 * 원문 대신 fallback을 같은 칸에 맞춰 돌려준다. `…`로 끝나는 fallback(역할 표 밖
 * 이름의 "앞 6글자 + `…`" — `role.ts`)은 가운데 줄임 대신 앞 글자만 줄인다(설계 §3.2 —
 * 가운데 줄임이면 `…`가 둘 생긴다).
 */

import type { Status } from "@agent-office/shared/screen";
import { ELLIPSIS, graphemesOf, middleEllipsis } from "./middle-ellipsis.ts";
import { statusBorderPx, TAG_BORDER_PX } from "./status-border.ts";

/** 줄인 글에서 `…`를 뺀 원문 grapheme 수가 이 미만이면 fallback으로 바꾼다. */
const FALLBACK_MIN_CHARS = 6;

/** `.label`의 `padding: 0 4px` — 한쪽. */
export const LABEL_PADDING_X_PX = 4;
/** `.label`의 `border-left-width: 3px`(팀 띠). */
export const LABEL_BORDER_LEFT_PX = 3;
/** `.label`의 `line-height: 14px`(위아래 패딩 0) — 이름표 상자 높이 = 이 값 + 위아래 테두리. */
export const LABEL_LINE_HEIGHT_PX = 14;

/** 상태 규칙이 없는 이름표의 여백 — 왼쪽 띠 3 + 오른쪽 `.tag` 테두리 1 + 패딩 4 + 4.
 * `box-sizing: border-box`인 칸 폭(maxWidth)에서 이 값을 빼면 글이 실제로 들어갈 칸 폭. */
export const LABEL_BOX_INSET_PX =
  LABEL_BORDER_LEFT_PX + TAG_BORDER_PX + 2 * LABEL_PADDING_X_PX;

/** 이름표가 굵은 상태 — `.waiting`만(`.bubble.failed`의 굵게는 말풍선 전용). */
const BOLD_LABEL: ReadonlySet<Status> = new Set(["waiting"]);

export function labelIsBold(status: Status): boolean {
  return BOLD_LABEL.has(status);
}

/** 상태별 여백 — 오른쪽 테두리만 상태 규칙(2px)을 따른다(왼쪽은 늘 팀 띠 3px). */
export function labelBoxInset(status: Status): number {
  return LABEL_BORDER_LEFT_PX + statusBorderPx(status) + 2 * LABEL_PADDING_X_PX;
}

/** 이름표 상자 높이(CSS px) — 말풍선이 피할 장애물 높이(`bubble-layout.ts`, Ruling 7). */
export function labelBoxHeight(status: Status): number {
  return LABEL_LINE_HEIGHT_PX + 2 * statusBorderPx(status);
}

/** 글 폭 측정기 — `bold`면 굵은 글꼴로 잰다. */
export type LabelMeasure = (text: string, bold: boolean) => number;

interface Fit {
  readonly label: string;
  readonly boxWidthPx: number;
  readonly bold: boolean;
  readonly inset: number;
  readonly fallback: string | null;
  readonly text: string;
  readonly fellBack: boolean;
  readonly fallbackText: string | null;
  readonly width: number;
  readonly fallbackWidth: number | null;
}

export interface LabelFitResult {
  readonly text: string;
  /** 대체 글로 바뀌었나(원문이 `FALLBACK_MIN_CHARS` grapheme 미만만 남아) —
   * 구역별 두 번째 단계(`overlay.ts`)가 재측정 없이 읽어 같은 구역 나머지도
   * 맞춘다(설계 §3.1). */
  readonly fellBack: boolean;
  /** `fallback`을 같은 칸에 맞춘 글 — `fellBack`과 무관하게 `fallback`을 줬으면
   * 늘 계산해 둔다(null이면 `fallback`을 안 줬다). 구역 두 번째 단계가 강제로
   * 쓸 때 이 값을 그대로 쓴다(재측정 없음). */
  readonly fallbackText: string | null;
  /** `text`를 쓴 이름표 상자 폭(CSS px, 여백 포함·칸 폭 이하) — 말풍선이 이름표를 피할 때
   * 장애물 폭으로 읽는다(Ruling 7). 맞출 때 함께 재 두어 틱마다 다시 안 잰다. */
  readonly width: number;
  /** `fallbackText`를 쓴 이름표 상자 폭(같은 방식, `fallbackText`가 null이면 null). */
  readonly fallbackWidth: number | null;
}

export interface LabelFitter {
  /** key의 이름표 글을 칸 폭(`maxWidth`, CSS px)·상태(글꼴·여백)에 맞춰 줄인다.
   * `fallback`을 주면, 줄인 뒤 원문이 `FALLBACK_MIN_CHARS` grapheme 미만만
   * 남을 때 그 fallback을 같은 칸에 맞춰 대신 돌려준다. */
  fit(
    key: string,
    label: string,
    boxWidthPx: number,
    status: Status,
    fallback?: string | null,
  ): LabelFitResult;
  /** key가 사라지면 캐시도 지운다(overlay.ts가 entry를 지울 때 함께 부른다). */
  release(key: string): void;
}

/** fallback을 칸에 맞춘다 — `…`로 끝나면(앞 글자 + `…` 꼴) 들어가는 만큼 앞 글자 + `…`,
 * 아니면(`리드 N`) 가운데 줄임. 앞 글자는 많아야 6개라 하나씩 줄여 본다. */
function fitFallback(
  fallback: string,
  available: number,
  measure: (t: string) => number,
): string {
  if (!fallback.endsWith(ELLIPSIS)) {
    return middleEllipsis(fallback, available, measure);
  }
  if (!(available > 0)) return "";
  const chars = graphemesOf(fallback.slice(0, -ELLIPSIS.length));
  for (let n = chars.length; n > 0; n -= 1) {
    const text = chars.slice(0, n).join("") + ELLIPSIS;
    if (measure(text) <= available) return text;
  }
  return ELLIPSIS;
}

/** 줄인 글(`fitted`)이 fallback을 대신 써야 할 만큼 원문이 적게 남았는가. */
function needsFallback(
  fitted: string,
  fallback: string | null,
): fallback is string {
  if (fallback === null || !fitted.includes(ELLIPSIS)) return false;
  const remaining = graphemesOf(fitted).filter((g) => g !== ELLIPSIS).length;
  return remaining < FALLBACK_MIN_CHARS;
}

export function createLabelFitter(measure: LabelMeasure): LabelFitter {
  const cache = new Map<string, Fit>();
  return {
    fit(key, label, boxWidthPx, status, fallback) {
      const bold = labelIsBold(status);
      const inset = labelBoxInset(status);
      const normalizedFallback = fallback ?? null;
      const prev = cache.get(key);
      if (
        prev !== undefined &&
        prev.label === label &&
        prev.boxWidthPx === boxWidthPx &&
        prev.bold === bold &&
        prev.inset === inset &&
        prev.fallback === normalizedFallback
      ) {
        return {
          text: prev.text,
          fellBack: prev.fellBack,
          fallbackText: prev.fallbackText,
          width: prev.width,
          fallbackWidth: prev.fallbackWidth,
        };
      }
      const available = boxWidthPx - inset;
      const measureFn = (t: string): number => measure(t, bold);
      const fitted = middleEllipsis(label, available, measureFn);
      const fellBack = needsFallback(fitted, normalizedFallback);
      // fallback을 줬으면 fellBack과 무관하게 늘 같은 칸에 맞춰 둔다 — 구역
      // 두 번째 단계가 재측정 없이 강제로 쓸 때 읽는 값(설계 §3.1).
      const fallbackText =
        normalizedFallback === null
          ? null
          : fitFallback(normalizedFallback, available, measureFn);
      const text = fellBack ? (fallbackText as string) : fitted;
      const boxOf = (t: string): number =>
        Math.min(boxWidthPx, measureFn(t) + inset);
      const width = boxOf(text);
      const fallbackWidth = fallbackText === null ? null : boxOf(fallbackText);
      cache.set(key, {
        label,
        boxWidthPx,
        bold,
        inset,
        fallback: normalizedFallback,
        text,
        fellBack,
        fallbackText,
        width,
        fallbackWidth,
      });
      return { text, fellBack, fallbackText, width, fallbackWidth };
    },
    release(key) {
      cache.delete(key);
    },
  };
}
