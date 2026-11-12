/**
 * 캐릭터마다 다른 모습 — 설계 §3.2("머리 모양·머리색·옷색을 바꿔 구분").
 *
 * 행 key를 해시해 머리 모양 4 · 머리색 6 · 옷색 6 · 피부 3 중 하나씩 고르고,
 * `CHARACTER_SLOTS` 글자만 바꾼 `BASE_PALETTE` 사본을 돌려준다. 같은 key는
 * 언제나 같은 모습이다. 머리색은 외곽선(진갈색)과 섞이지 않게 가장 어두운
 * 것도 한 단계 밝게 골랐다(시험판 교훈).
 */

import type { Palette } from "./sprites/sprite.ts";
import { BASE_PALETTE, CHARACTER_SLOTS } from "./sprites/palette.ts";

export interface CharacterLook {
  readonly hairStyle: 0 | 1 | 2 | 3;
  readonly palette: Palette;
}

type Tone = readonly [base: string, shade: string];

const HAIR_TONES: readonly Tone[] = [
  ["#6b4a32", "#4f3524"], // 갈색
  ["#4d4458", "#3a3344"], // 흑발(푸른 기 — 외곽선과 구분)
  ["#e2b85a", "#b98d3a"], // 금발
  ["#b35a36", "#86402a"], // 붉은 머리
  ["#bdb6ad", "#8e8983"], // 은발
  ["#8a5a86", "#683f66"], // 자두색
];

const SHIRT_TONES: readonly Tone[] = [
  ["#5b7fa6", "#3f5a7d"], // 파랑
  ["#4b9a90", "#357068"], // 틸
  ["#e3825f", "#b35a36"], // 코랄
  ["#86a56c", "#5f7d4c"], // 세이지
  ["#e0b04a", "#b48630"], // 겨자
  ["#8a6aa6", "#664e7d"], // 보라
];

const SKIN_TONES: readonly Tone[] = [
  ["#f3cba3", "#c48a62"],
  ["#d9a074", "#a8704c"],
  ["#9a6440", "#734628"],
];

const HAIR_STYLE_COUNT = 4;

/** FNV-1a 32비트 + 섞기(비슷한 key도 고르게 퍼지게). */
function hash(key: string): number {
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

function pick(tones: readonly Tone[], value: number): Tone {
  const tone = tones[value % tones.length];
  if (tone === undefined) throw new Error("색 목록이 비어 있습니다.");
  return tone;
}

function toHairStyle(value: number): CharacterLook["hairStyle"] {
  const style = value % HAIR_STYLE_COUNT;
  return style === 1 || style === 2 || style === 3 ? style : 0;
}

export function lookFor(key: string): CharacterLook {
  const h = hash(key);
  const [hair, hairShade] = pick(HAIR_TONES, h >>> 2);
  const [shirt, shirtShade] = pick(SHIRT_TONES, h >>> 10);
  const [skin, skinShade] = pick(SKIN_TONES, h >>> 18);

  return {
    hairStyle: toHairStyle(h),
    palette: {
      ...BASE_PALETTE,
      [CHARACTER_SLOTS.hair]: hair,
      [CHARACTER_SLOTS.hairShade]: hairShade,
      [CHARACTER_SLOTS.shirt]: shirt,
      [CHARACTER_SLOTS.shirtShade]: shirtShade,
      [CHARACTER_SLOTS.skin]: skin,
      [CHARACTER_SLOTS.skinShade]: skinShade,
    },
  };
}
