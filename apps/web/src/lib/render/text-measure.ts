/**
 * 말풍선 글 폭 재기 — 설계 §3.8. 매 틱 레이아웃을 읽지 않으려고(S5 전역 제약)
 * `overlay.ts`는 글이 바뀔 때만 재고, 그 계산 자체도 (글, 상태) 조합으로
 * 여기서 캐시한다. `offscreenMeasure`는 실제 `.bubble` 글꼴로 `OffscreenCanvas`
 * 위에서 재고, 없으면(jsdom 등) 글자 수로 어림잡는다.
 */

import type { Status } from "@agent-office/shared/screen";
import { OVERLAY_FONT_FAMILY } from "./overlay-font.ts";

/** `.bubble` 테두리가 굵은(2px) 상태(overlay.module.css) — 나머지는 1px. */
const THICK_BORDER: ReadonlySet<Status> = new Set([
  "waiting",
  "failed",
  "done",
]);
/** `.bubble` 양옆 안쪽 여백(패딩 2px 6px) 합 논리 px. */
const INNER_PADDING = 12;
/** `.bubble`이 굵은 상태(overlay.module.css `.waiting`·`.bubble.failed`). */
const BOLD: ReadonlySet<Status> = new Set(["waiting", "failed"]);

/** `.bubble`의 CSS 글꼴(12px, `.tag` 글꼴 = `OVERLAY_FONT_FAMILY`)과 같은 캔버스 `font`. */
export function measureFont(status: Status): string {
  return `${BOLD.has(status) ? "bold " : ""}12px ${OVERLAY_FONT_FAMILY}`;
}

/**
 * `raw`를 (글, 상태) 조합으로 캐시한다. 같은 조합은 한 번만 재고, 서로 다른
 * 조합이 `limit`를 넘으면 캐시를 비우고 다시 잰다.
 */
export function createTextMeasurer(
  raw: (text: string, status: Status) => number,
  limit = 512,
): (text: string, status: Status) => number {
  const cache = new Map<string, number>();
  return (text, status) => {
    const key = `${status}\u0000${text}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    if (cache.size >= limit) cache.clear();
    const value = raw(text, status);
    cache.set(key, value);
    return value;
  };
}

export function offscreenMeasure(): (text: string, status: Status) => number {
  const fallback = (text: string): number => text.length * 12 + 16;
  if (typeof OffscreenCanvas === "undefined") return fallback;
  const ctx = new OffscreenCanvas(1, 1).getContext("2d");
  if (ctx === null) return fallback;
  return (text, status) => {
    ctx.font = measureFont(status);
    const border = (THICK_BORDER.has(status) ? 2 : 1) * 2;
    return ctx.measureText(text).width + INNER_PADDING + border;
  };
}

/** `.label`의 CSS 글꼴(11px, 굵기 없음, `OVERLAY_FONT_FAMILY`)과 같은 캔버스 `font`. */
export function measureLabelFont(): string {
  return `11px ${OVERLAY_FONT_FAMILY}`;
}

/** 이름표 순수 글 폭(패딩·테두리 없음 — 칸 폭 계산은 `overlay-label-fit.ts`가 맡는다).
 * `OffscreenCanvas`가 없으면(jsdom) 글자 수 × 4로 어림잡는다 — 실제 브라우저는 늘 있다. */
export function offscreenLabelMeasure(): (text: string) => number {
  const fallback = (text: string): number => text.length * 4;
  if (typeof OffscreenCanvas === "undefined") return fallback;
  const ctx = new OffscreenCanvas(1, 1).getContext("2d");
  if (ctx === null) return fallback;
  return (text) => {
    ctx.font = measureLabelFont();
    return ctx.measureText(text).width;
  };
}

/** `raw`를 글(text)만으로 캐시한다 — 이름표 폭은 상태에 안 걸린다. */
export function createLabelMeasurer(
  raw: (text: string) => number,
  limit = 512,
): (text: string) => number {
  const cache = new Map<string, number>();
  return (text) => {
    const cached = cache.get(text);
    if (cached !== undefined) return cached;
    if (cache.size >= limit) cache.clear();
    const value = raw(text);
    cache.set(text, value);
    return value;
  };
}
