/**
 * 외형 고르기 — 프레임의 외형 씨앗(`lookSeed(key)`)으로 외형 목록 중 하나. 같은 key는 늘
 * 같은 외형이다(Review Focus 4). 목록이 비면 null — 그리는 쪽이 캡슐로 대체한다.
 */

export function pickLook<T>(seed: number, looks: readonly T[]): T | null {
  return looks[seed % looks.length] ?? null;
}
