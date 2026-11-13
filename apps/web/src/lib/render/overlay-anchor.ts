/**
 * 말풍선·이름표의 가로 기준점 — 설계 §5.6. 실제 폭을 재지 않고(매 틱 레이아웃
 * 읽기를 피함) 최대 폭의 반으로 가장자리인지 가린 뒤, 정렬 기준을 바꿔
 * 사무실 밖으로 나가지 않으면서 주인 바로 위에 둔다.
 * - 왼쪽 가장자리: 왼쪽 끝 정렬, 왼쪽 끝 = x − 꼬리 여백(0 아래로 안 감)
 * - 오른쪽 가장자리: 오른쪽 끝 정렬, 오른쪽 끝 = x + 꼬리 여백(사무실 폭을 안 넘음)
 * - 그 밖: 가운데
 */

export type Align = "start" | "center" | "end";

/** 끝 정렬일 때 주인(꼬리)과 요소 끝 사이 px. */
export const TAIL_INSET = 12;

export interface Anchor {
  /** 정렬에 따라 왼쪽 끝·가운데·오른쪽 끝의 화면 x(px). */
  readonly x: number;
  readonly align: Align;
}

/** `x`·`officeWidth`는 배율을 곱한 화면 px. */
export function anchor(
  x: number,
  maxWidth: number,
  officeWidth: number,
): Anchor {
  const half = maxWidth / 2;
  if (x < half) return { x: Math.max(0, x - TAIL_INSET), align: "start" };
  if (officeWidth - x < half) {
    return { x: Math.min(officeWidth, x + TAIL_INSET), align: "end" };
  }
  return { x, align: "center" };
}
