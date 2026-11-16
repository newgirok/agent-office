/**
 * 캐릭터마다 다른 외형의 씨앗 — 행 key를 해시한 수(0 ~ 2³²−1). 같은 key는 언제나 같은
 * 수다. 실제 외형(사람 모델)은 렌더러가 이 수로 고른다(`render3d/look.ts`의 `pickLook`).
 */

/** FNV-1a 32비트 + 섞기(비슷한 key도 고르게 퍼지게). */
export function lookSeed(key: string): number {
  let h = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    h ^= key.charCodeAt(index);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
