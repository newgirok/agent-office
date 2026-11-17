/**
 * 팻말·`+N팀` 판 앞면 그리기 — 설계 §2.1. three를 모르는 순수 함수(2D 캔버스 문맥만).
 * 글은 `fillText`로만 그린다(S5 — HTML로 해석하지 않는다). 캔버스 URL은 만들지 않는다
 * (`toDataURL`·`toBlob` 없음 — CSP·S7). 키(`zoneFaceKey`·`plaqueFaceKey`)가 바뀔 때만
 * 부른다(`sign-boards.ts`).
 */

import { middleEllipsis } from "../render/middle-ellipsis.ts";
import { OVERLAY_FONT_FAMILY } from "../render/overlay-font.ts";
import { SIGN_FRAME } from "../render/world-heights.ts";

/** `CanvasRenderingContext2D`가 만족하는 최소 모양 — 테스트는 기록하는 가짜를 쓴다. */
export interface SignContext {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { readonly width: number };
}

interface FaceSize {
  readonly width: number;
  readonly height: number;
}

export const SIGN_TEXTURE_WIDTH = 1024;

/** 월드 판 크기 → 테두리 안 크림 판 비율의 캔버스 px. */
export function faceSize(width: number, tall: number): FaceSize {
  const ratio = (tall - 2 * SIGN_FRAME) / (width - 2 * SIGN_FRAME);
  return {
    width: SIGN_TEXTURE_WIDTH,
    height: Math.round(SIGN_TEXTURE_WIDTH * ratio),
  };
}

/** 판 크림·진갈 글·`+N` 칩(진한 크림)·기다림 노랑 — 상태색은 오버레이 CSS 값 그대로. */
export const FACE_COLORS = {
  plate: "#fbf1dc",
  ink: "#2b1d1a",
  chip: "#e6d7b8",
  waiting: "#ffd23f",
} as const;

export interface ZoneFace {
  readonly name: string;
  readonly hidden: number;
  readonly hiddenWaiting: boolean;
}

export interface PlaqueFace {
  readonly hiddenTeams: number;
  readonly waiting: boolean;
}

/** 값으로 비교(매 틱 문자열을 만들지 않음) — null 쌍은 같음, 한쪽만 null이면 다름. */
export function sameZoneFace(a: ZoneFace | null, b: ZoneFace | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.name === b.name &&
    a.hidden === b.hidden &&
    a.hiddenWaiting === b.hiddenWaiting
  );
}

export function samePlaqueFace(
  a: PlaqueFace | null,
  b: PlaqueFace | null,
): boolean {
  if (a === null || b === null) return a === b;
  return a.hiddenTeams === b.hiddenTeams && a.waiting === b.waiting;
}

/** `+2`·기다림이면 `!+2`(색에만 기대지 않게 "!" 글자도), `suffix`는 `+N팀`의 "팀". */
export function countText(
  hidden: number,
  waiting: boolean,
  suffix: string,
): string {
  return `${waiting ? "!" : ""}+${hidden}${suffix}`;
}

/** 판 높이의 0.62 굵게 — 판 하나에 한 줄. */
function setFont(ctx: SignContext, size: FaceSize): void {
  ctx.font = `600 ${Math.round(0.62 * size.height)}px ${OVERLAY_FONT_FAMILY}`;
  ctx.textBaseline = "middle";
}

function fill(ctx: SignContext, size: FaceSize, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size.width, size.height);
}

function fitText(ctx: SignContext, text: string, width: number): string {
  return middleEllipsis(text, width, (s) => ctx.measureText(s).width);
}

/** 오른쪽 끝 `+N` 칩 — 그린 칩 폭(없으면 0). */
function drawChip(
  ctx: SignContext,
  size: FaceSize,
  face: ZoneFace,
  pad: number,
): number {
  if (face.hidden <= 0) return 0;
  const text = countText(face.hidden, face.hiddenWaiting, "");
  const chipHeight = Math.round(0.78 * size.height);
  const inset = Math.round(0.18 * size.height);
  const chipWidth = Math.round(ctx.measureText(text).width) + 2 * inset;
  const x = size.width - pad - chipWidth;
  ctx.fillStyle = face.hiddenWaiting ? FACE_COLORS.waiting : FACE_COLORS.chip;
  ctx.fillRect(
    x,
    Math.round((size.height - chipHeight) / 2),
    chipWidth,
    chipHeight,
  );
  ctx.fillStyle = FACE_COLORS.ink;
  ctx.textAlign = "center";
  ctx.fillText(text, x + chipWidth / 2, size.height / 2);
  return chipWidth;
}

export function drawZoneFace(
  ctx: SignContext,
  size: FaceSize,
  face: ZoneFace,
): void {
  fill(ctx, size, FACE_COLORS.plate);
  setFont(ctx, size);
  const pad = Math.round(0.04 * size.width);
  const chip = drawChip(ctx, size, face, pad);
  const slot = size.width - 2 * pad - (chip > 0 ? chip + pad / 2 : 0);
  ctx.fillStyle = FACE_COLORS.ink;
  ctx.textAlign = "left";
  ctx.fillText(fitText(ctx, face.name, slot), pad, size.height / 2);
}

export function drawPlaqueFace(
  ctx: SignContext,
  size: FaceSize,
  face: PlaqueFace,
): void {
  fill(ctx, size, face.waiting ? FACE_COLORS.waiting : FACE_COLORS.plate);
  setFont(ctx, size);
  const pad = Math.round(0.04 * size.width);
  const text = countText(face.hiddenTeams, face.waiting, "팀");
  ctx.fillStyle = FACE_COLORS.ink;
  ctx.textAlign = "center";
  ctx.fillText(
    fitText(ctx, text, size.width - 2 * pad),
    size.width / 2,
    size.height / 2,
  );
}
