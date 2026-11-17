/**
 * 가운데 줄임 — 설계 §2.1. 프로젝트·폴더 이름은 앞(공통 접두)과 끝(구분 꼬리)이 둘 다 뜻을
 * 가져서, 넘치면 앞 ⌈n/2⌉·뒤 ⌊n/2⌋ 글자 묶음 사이를 `…`로 줄인다(macOS Finder·Apple
 * `byTruncatingMiddle`과 같은 용도). 글자는 `Intl.Segmenter`의 grapheme 묶음 단위 —
 * 서로게이트 쌍뿐 아니라 ZWJ로 이은 이모지 묶음(가족 이모지 등)도 가르지 않는다.
 */

export const ELLIPSIS = "…";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** 글을 grapheme 묶음 배열로 — 모듈 하나에 둬 재사용한다(`overlay-label-fit.ts`도 쓴다). */
export function graphemesOf(text: string): string[] {
  return [...segmenter.segment(text)].map((s) => s.segment);
}

function keep(chars: readonly string[], n: number): string {
  const head = Math.ceil(n / 2);
  const tail = n - head;
  return (
    chars.slice(0, head).join("") +
    ELLIPSIS +
    chars.slice(chars.length - tail).join("")
  );
}

/**
 * `measure(text) ≤ maxWidth`면 그대로, 아니면 `keep(n)`이 `maxWidth` 안인 가장 큰 n
 * (n이 하나 늘면 글자 하나가 붙으므로 폭은 n에 단조 — 이분 탐색). n = 1도 안 되면 `…`.
 * `maxWidth`가 NaN·0 이하면 빈 글.
 */
export function middleEllipsis(
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
): string {
  if (!(maxWidth > 0)) return "";
  if (measure(text) <= maxWidth) return text;
  const chars = graphemesOf(text);
  let best = 0;
  let lo = 1;
  let hi = chars.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (measure(keep(chars, mid)) <= maxWidth) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best === 0 ? ELLIPSIS : keep(chars, best);
}
