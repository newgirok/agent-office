import { describe, expect, it } from "vitest";
import { characterFrameKey, composeCharacter } from "./bake-cache.ts";
import type { CharacterLook } from "./character-look.ts";
import { lookFor } from "./character-look.ts";
import type { Pose } from "./sprites/character-sprites.ts";
import {
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
  HAIR_STYLES,
  HAIR_STYLES_BACK,
  HEAD_OFFSETS,
} from "./sprites/character-sprites.ts";
import { CHARACTER_SLOTS } from "./sprites/palette.ts";
import type { SpriteDef } from "./sprites/sprite.ts";
import { spriteToRgba } from "./sprites/sprite.ts";

const LOOK = lookFor("s1");

function withHair(hairStyle: CharacterLook["hairStyle"]): CharacterLook {
  return { ...LOOK, hairStyle };
}

function recolor(slot: string, color: string): CharacterLook {
  return { ...LOOK, palette: { ...LOOK.palette, [slot]: color } };
}

/** 머리카락의 불투명 픽셀이 모두 합성 결과의 (머리 자리 + 그 칸)에 그대로 있다. */
function expectHairOnTop(
  out: Uint8ClampedArray,
  hair: SpriteDef,
  look: CharacterLook,
  pose: Pose,
): void {
  const head = HEAD_OFFSETS[pose][0];
  if (head === undefined) throw new Error("머리 자리가 없습니다.");
  const rgba = spriteToRgba(hair, look.palette);
  let checked = 0;
  for (let y = 0; y < hair.height; y += 1) {
    for (let x = 0; x < hair.width; x += 1) {
      const from = (y * hair.width + x) * 4;
      if (rgba[from + 3] === 0) continue;
      const to = ((head.y + y) * CHARACTER_WIDTH + head.x + x) * 4;
      expect([...out.slice(to, to + 4)]).toEqual([
        ...rgba.slice(from, from + 4),
      ]);
      checked += 1;
    }
  }
  expect(checked).toBeGreaterThan(0);
}

describe("composeCharacter", () => {
  it("같은 입력 두 번 → 같은 배열", () => {
    expect(composeCharacter(LOOK, "sit-type", 1)).toEqual(
      composeCharacter(LOOK, "sit-type", 1),
    );
  });

  it("결과 길이 = 틀 크기 × 4", () => {
    expect(composeCharacter(LOOK, "stand", 0)).toHaveLength(
      CHARACTER_WIDTH * CHARACTER_HEIGHT * 4,
    );
  });

  it("앞모습은 HAIR_STYLES, 뒷모습은 HAIR_STYLES_BACK을 머리 자리에 겹친다", () => {
    const look = withHair(2);
    expectHairOnTop(
      composeCharacter(look, "sit-think", 0),
      HAIR_STYLES[2] as SpriteDef,
      look,
      "sit-think",
    );
    expectHairOnTop(
      composeCharacter(look, "stand-window", 0),
      HAIR_STYLES_BACK[2] as SpriteDef,
      look,
      "stand-window",
    );
  });

  it("머리색이 다르면 머리 영역 픽셀이 다르다", () => {
    const other = Array.from({ length: 50 }, (_, index) =>
      lookFor(`key-${index}`),
    ).find(
      (look) =>
        look.hairStyle === LOOK.hairStyle &&
        look.palette[CHARACTER_SLOTS.hair] !==
          LOOK.palette[CHARACTER_SLOTS.hair],
    );
    if (other === undefined) throw new Error("다른 머리색 key가 없습니다.");
    const head = HEAD_OFFSETS.stand[0];
    if (head === undefined) throw new Error("머리 자리가 없습니다.");
    const a = composeCharacter(LOOK, "stand", 0);
    const b = composeCharacter(other, "stand", 0);
    const hair = HAIR_STYLES[LOOK.hairStyle] as SpriteDef;
    let differs = 0;
    for (let y = head.y; y < head.y + hair.height; y += 1) {
      for (let x = head.x; x < head.x + hair.width; x += 1) {
        const at = (y * CHARACTER_WIDTH + x) * 4;
        if (a[at] !== b[at] || a[at + 1] !== b[at + 1]) differs += 1;
      }
    }
    expect(differs).toBeGreaterThan(0);
  });
});

describe("characterFrameKey", () => {
  it("머리 모양·머리색·옷색·자세·프레임이 다르면 키가 다르다", () => {
    const keys = [
      characterFrameKey(LOOK, "sit-type", 0),
      characterFrameKey(withHair(LOOK.hairStyle === 0 ? 1 : 0), "sit-type", 0),
      characterFrameKey(
        recolor(CHARACTER_SLOTS.hair, "#010203"),
        "sit-type",
        0,
      ),
      characterFrameKey(
        recolor(CHARACTER_SLOTS.shirt, "#010203"),
        "sit-type",
        0,
      ),
      characterFrameKey(LOOK, "sit-read", 0),
      characterFrameKey(LOOK, "sit-type", 1),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("같은 입력 → 같은 키", () => {
    expect(characterFrameKey(lookFor("s1"), "stand", 0)).toBe(
      characterFrameKey(lookFor("s1"), "stand", 0),
    );
  });
});
