/**
 * 팻말 글꼴 준비 — 8단계 설계 §5, Review Focus 2. `document.fonts.load`로 IBM Plex Sans KR
 * 400·600을 미리 불러온 뒤에만 팻말을 그린다(`sign-face.ts`·`sign-boards.ts`). 로드가
 * 거부돼도(차단·손상) "준비됨"으로 치고 그대로 그린다 — 캔버스 `fillText`는 그 순간 쓸 수
 * 있는 글꼴(대체 포함, `OVERLAY_FONT_FAMILY`)로 그려지므로 팻말이 빈 칸이 되지 않는다.
 * three를 모르는 순수 로직(DOM `FontFaceSet`은 최소 모양으로만 받는다 — 테스트는 가짜를 쓴다).
 */

import { OVERLAY_FONT_FAMILY } from "../render/overlay-font.ts";

/** `document.fonts`가 만족하는 최소 모양. */
export interface FontLoader {
  load(font: string): Promise<unknown>;
}

/** Regular·SemiBold 둘 다 미리 불러온다 — 하나라도 거부돼도(`allSettled`) resolve. */
function waitForFonts(fonts: FontLoader | undefined): Promise<void> {
  if (fonts === undefined) return Promise.resolve();
  return Promise.allSettled([
    fonts.load(`400 16px ${OVERLAY_FONT_FAMILY}`),
    fonts.load(`600 16px ${OVERLAY_FONT_FAMILY}`),
  ]).then(() => undefined);
}

export interface SignFontsReady<B> {
  /** 글꼴 준비 전엔 board만 쌓아 둔다(가장 최근 값). 준비되면 즉시 draw(board)를 부른다. */
  setBoard(board: B): void;
}

/** `draw`는 글꼴이 준비된 뒤(또는 거부로 끝난 뒤)에만 불린다 — 준비되기 전 board는
 * 그리지 않고 쌓아만 둔다(마지막 값만). */
export function createSignFontsReady<B>(
  fonts: FontLoader | undefined,
  draw: (board: B) => void,
): SignFontsReady<B> {
  let ready = false;
  let pending: B | null = null;
  void waitForFonts(fonts).then(() => {
    ready = true;
    if (pending !== null) draw(pending);
  });
  return {
    setBoard(board) {
      pending = board;
      if (ready) draw(board);
    },
  };
}
