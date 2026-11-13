/**
 * 캐릭터 합성 — 설계 §3.2(부품 겹치기, 고정 틀 + 기준점).
 *
 * 몸 프레임 RGBA 위에 머리카락(뒷모습 자세는 뒷머리)을 `HEAD_OFFSETS` 자리에
 * 겹친 한 장을 만든다. 순수 함수라 jsdom에서 테스트하고, 렌더러는
 * `characterFrameKey`가 같은 프레임의 텍스처를 한 번만 만든다.
 */

import type { CharacterLook } from "./character-look.ts";
import type { Pose } from "./sprites/character-sprites.ts";
import {
  BACK_VIEW_POSES,
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
  HAIR_STYLES,
  HAIR_STYLES_BACK,
  HEAD_OFFSETS,
  POSE_FRAMES,
} from "./sprites/character-sprites.ts";
import { CHARACTER_SLOTS } from "./sprites/palette.ts";
import { spriteToRgba } from "./sprites/sprite.ts";

/** 모습(머리 모양·슬롯 색)·자세·프레임 — 합성 결과를 바꾸는 것 전부. */
export function characterFrameKey(
  look: CharacterLook,
  pose: Pose,
  frame: number,
): string {
  const colors = Object.values(CHARACTER_SLOTS).map(
    (slot) => look.palette[slot] ?? "",
  );
  return [look.hairStyle, ...colors, pose, frame].join("|");
}

/** 모르는 자세·프레임·머리 모양이면 던진다(렌더러는 그 캐릭터만 건너뛴다). */
export function composeCharacter(
  look: CharacterLook,
  pose: Pose,
  frame: number,
): Uint8ClampedArray {
  const body = POSE_FRAMES[pose]?.[frame];
  const head = HEAD_OFFSETS[pose]?.[frame];
  const styles = BACK_VIEW_POSES.includes(pose)
    ? HAIR_STYLES_BACK
    : HAIR_STYLES;
  const hair = styles[look.hairStyle];
  if (body === undefined || head === undefined || hair === undefined) {
    throw new Error(`그릴 수 없는 캐릭터 프레임: ${pose} ${frame}`);
  }

  const out = spriteToRgba(body, look.palette);
  const hairRgba = spriteToRgba(hair, look.palette);
  for (let y = 0; y < hair.height; y += 1) {
    const ty = head.y + y;
    if (ty < 0 || ty >= CHARACTER_HEIGHT) continue;
    for (let x = 0; x < hair.width; x += 1) {
      const tx = head.x + x;
      const from = (y * hair.width + x) * 4;
      if (tx < 0 || tx >= CHARACTER_WIDTH || hairRgba[from + 3] === 0) continue;
      out.set(
        hairRgba.subarray(from, from + 4),
        (ty * CHARACTER_WIDTH + tx) * 4,
      );
    }
  }
  return out;
}
