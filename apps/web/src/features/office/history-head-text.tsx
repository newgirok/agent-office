/**
 * 기록 창 머리 글 한 칸(역할·브랜치, 프로젝트) — `history-panel.tsx`에서 나눔(250줄 제한).
 * 칸 폭에 맞춰 `middleEllipsis`로 가운데를 줄인다(설계 §3.4). 줄였으면 줄인 글은 눈에만
 * 보이고(`aria-hidden`, 호버 `title`에 전체 이름) 전체 글은 눈에만 숨겨 화면 읽기 도구가
 * 늘 전체 이름을 읽는다(최종 리뷰 M4 — 앱 제목 띠 칩 `.long`·`.short`와 같은 방식).
 */

import type { JSX } from "react";
import { middleEllipsis } from "../../lib/render/middle-ellipsis.ts";
import { OVERLAY_FONT_FAMILY } from "../../lib/render/overlay-font.ts";
import styles from "./history-panel.module.css";

/** 머리 글(역할·브랜치, 프로젝트) 폭 재기 — `.panel` 글꼴(12px, `OVERLAY_FONT_FAMILY`),
 * `.role`은 굵게(600). `OffscreenCanvas`가 없으면(jsdom 등) 글자 수 × 7로 어림잡는다. */
export function headTextMeasure(): (text: string, bold: boolean) => number {
  const fallback = (text: string): number => text.length * 7;
  if (typeof OffscreenCanvas === "undefined") return fallback;
  const ctx = new OffscreenCanvas(1, 1).getContext("2d");
  if (ctx === null) return fallback;
  return (text, bold) => {
    ctx.font = `${bold ? "600 " : ""}12px ${OVERLAY_FONT_FAMILY}`;
    return ctx.measureText(text).width;
  };
}

const measureHead = headTextMeasure();

/** `width`가 안 쟀으면(0) 원문 그대로, 쟀으면 가운데 줄인 글 — 줄였으면 줄인 글(aria-hidden)
 * + 눈에만 숨긴 전체 글. */
export function HeadText(props: {
  text: string;
  width: number;
  bold: boolean;
  className: string | undefined;
}): JSX.Element {
  const { text, width, bold, className } = props;
  const fitted =
    width > 0 ? middleEllipsis(text, width, (s) => measureHead(s, bold)) : text;
  if (fitted === text) return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      <span aria-hidden="true" title={text}>
        {fitted}
      </span>
      <span className={styles.srOnly}>{text}</span>
    </span>
  );
}
