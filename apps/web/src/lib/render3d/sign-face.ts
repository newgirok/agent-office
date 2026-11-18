/**
 * 90년대 각인 플라스틱 판 앞면 그리기 — 9단계 설계 §2. 구역 명판(검정 바탕·흰 글자·흰 겹테,
 * 라틴 대문자), 명판 왼쪽 끝 `+N`·`!+N` 카드(흰·노랑 판), 북쪽 벽 `+N팀` 판. three를 모르는 순수 함수(2D
 * 캔버스 문맥만). 글은 `fillText`로만 그린다(S5 — HTML로 해석하지 않는다). 캔버스 URL은
 * 만들지 않는다(`toDataURL`·`toBlob` 없음 — CSP·S7). 면 값이 바뀔 때만 부른다(`sign-boards.ts`).
 */

import { middleEllipsis } from "../render/middle-ellipsis.ts";
import { OVERLAY_FONT_FAMILY } from "../render/overlay-font.ts";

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

/** 판 크기(월드) → 캔버스 px — 판 앞면 전체(테두리 도형 없음). `textureWidth`를 생략하면
 * 명판·`+N팀` 판의 폭 1024. 화면에 작게 보이는 판(카드)은 호출하는 쪽이 그 판 월드 폭에
 * 비례한 작은 값을 준다(9단계 최종 리뷰 Ruling 4 — 과샘플링 줄이기, GPU 텍스처 메모리). */
export function plateCanvasSize(
  width: number,
  tall: number,
  textureWidth: number = SIGN_TEXTURE_WIDTH,
): FaceSize {
  return {
    width: textureWidth,
    height: Math.round((textureWidth * tall) / width),
  };
}

/**
 * 각인 플라스틱 — 윗층 색(`base`, 바탕)·깎아 드러난 속심 색(`core`, 글·겹테). 명판은 검정
 * (남색은 Z2 팀 색 `#332288`과 겹쳐 그 팀 띠가 안 보였다 — 검정은 네 팀 색 모두와 갈린다).
 * 노랑은 기다림 상태색(오버레이 CSS 값) 그대로.
 */
export const PLATE_COLORS = {
  black: { base: "#161616", core: "#f4f2ec" },
  white: { base: "#f2efe6", core: "#1d1d1f" },
  yellow: { base: "#ffd23f", core: "#1d1d1f" },
} as const;

type PlateLook = (typeof PLATE_COLORS)[keyof typeof PLATE_COLORS];

/** IBM Plex Sans KR 대문자 높이(OS/2 `sCapHeight` 698 / 1000 em). */
export const CAP_HEIGHT = 0.698;
/** 글자 크기 = 판 캔버스 높이 × 이 값. 명판 0.64 — 판 세로 0.78월드에서 em 0.5월드. */
export const NAME_FONT_SCALE = 0.64;
const COUNT_FONT_SCALE = 0.62;
const PLAQUE_FONT_SCALE = 0.5;

/** 명판 면 값 — 이름과, 왼쪽 끝에서 카드가 덮는 폭 비율(카드가 없으면 0). */
export interface NameFace {
  readonly name: string;
  readonly reserve: number;
}

export function sameNameFace(a: NameFace | null, b: NameFace | null): boolean {
  if (a === null || b === null) return a === b;
  return a.name === b.name && a.reserve === b.reserve;
}

/** 숨은 수 `+N`·`!+N` 면 값 — 카드(숨은 멤버)·`+N팀` 판(숨은 팀) 둘 다. */
export interface CountFace {
  readonly count: number;
  readonly waiting: boolean;
}

/** 값으로 비교(매 틱 문자열을 만들지 않음) — null 쌍은 같음, 한쪽만 null이면 다름. */
export function sameCountFace(
  a: CountFace | null,
  b: CountFace | null,
): boolean {
  if (a === null || b === null) return a === b;
  return a.count === b.count && a.waiting === b.waiting;
}

/** `+2`·기다림이면 `!+2`(색에만 기대지 않게 "!" 글자도), `suffix`는 `+N팀`의 "팀". */
export function countText(
  hidden: number,
  waiting: boolean,
  suffix: string,
): string {
  return `${waiting ? "!" : ""}+${hidden}${suffix}`;
}

/** 명판 글 — 라틴 글자만 대문자(각인판 관습), 한글·숫자·다른 글자는 그대로. */
export function plateText(name: string): string {
  return name.replace(/\p{Script=Latin}+/gu, (s) => s.toUpperCase());
}

function fitText(ctx: SignContext, text: string, width: number): string {
  return middleEllipsis(text, width, (s) => ctx.measureText(s).width);
}

/** 각인 겹테 — 가장자리 안쪽 가는 선 넷. */
function engravedBorder(ctx: SignContext, size: FaceSize, color: string): void {
  const inset = Math.round(0.11 * size.height);
  const line = Math.max(2, Math.round(0.035 * size.height));
  const w = size.width - 2 * inset;
  const h = size.height - 2 * inset;
  ctx.fillStyle = color;
  ctx.fillRect(inset, inset, w, line);
  ctx.fillRect(inset, inset + h - line, w, line);
  ctx.fillRect(inset, inset, line, h);
  ctx.fillRect(inset + w - line, inset, line, h);
}

/** 바탕 → 겹테 → 한 줄 글 — 글은 `left` ~ 오른쪽 끝 칸 가운데, 대문자 키가 판 세로 가운데에
 * 오게 글 바닥선을 둔다. */
function engravedPlate(
  ctx: SignContext,
  size: FaceSize,
  look: PlateLook,
  text: string,
  scale: number,
  left = 0,
): void {
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, size.width, size.height);
  engravedBorder(ctx, size, look.core);
  const px = Math.round(scale * size.height);
  ctx.font = `600 ${px}px ${OVERLAY_FONT_FAMILY}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillStyle = look.core;
  const pad = Math.round(0.22 * size.height);
  ctx.fillText(
    fitText(ctx, text, size.width - left - 2 * pad),
    (left + size.width) / 2,
    (size.height + CAP_HEIGHT * px) / 2,
  );
}

/** 구역 명판 — 프로젝트 이름(라틴 대문자, 길면 가운데 줄임). 카드가 덮는 왼쪽 끝은 비운다. */
export function drawNameplate(
  ctx: SignContext,
  size: FaceSize,
  face: NameFace,
): void {
  engravedPlate(
    ctx,
    size,
    PLATE_COLORS.black,
    plateText(face.name),
    NAME_FONT_SCALE,
    size.width * face.reserve,
  );
}

/** 명판 왼쪽 끝 카드 — `+N`(흰 판) / `!+N`(노란 판). */
export function drawTab(
  ctx: SignContext,
  size: FaceSize,
  face: CountFace,
): void {
  engravedPlate(
    ctx,
    size,
    face.waiting ? PLATE_COLORS.yellow : PLATE_COLORS.white,
    countText(face.count, face.waiting, ""),
    COUNT_FONT_SCALE,
  );
}

/** 북쪽 벽 `+N팀` 판 — 검정 각인 판, 기다림이면 노란 판. */
export function drawTeamPlaque(
  ctx: SignContext,
  size: FaceSize,
  face: CountFace,
): void {
  engravedPlate(
    ctx,
    size,
    face.waiting ? PLATE_COLORS.yellow : PLATE_COLORS.black,
    countText(face.count, face.waiting, "팀"),
    PLAQUE_FONT_SCALE,
  );
}
