import { describe, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import { BASE_PALETTE, CHARACTER_SLOTS } from "./sprites/palette.ts";

describe("lookFor", () => {
  it("같은 key는 같은 모습이다", () => {
    expect(lookFor("s1")).toEqual(lookFor("s1"));
  });

  it("서로 다른 key 20개에서 (머리 모양, 머리색, 옷색) 조합이 10가지 이상 나온다", () => {
    const combos = new Set<string>();
    for (let index = 0; index < 20; index += 1) {
      const look = lookFor(`session-${index}:agent`);
      combos.add(
        [
          look.hairStyle,
          look.palette[CHARACTER_SLOTS.hair],
          look.palette[CHARACTER_SLOTS.shirt],
        ].join("|"),
      );
    }
    expect(combos.size).toBeGreaterThanOrEqual(10);
  });

  it("결과 팔레트가 캐릭터 슬롯 글자를 모두 갖고 기본 팔레트 글자도 유지한다", () => {
    const { palette, hairStyle } = lookFor("s1");
    for (const slot of Object.values(CHARACTER_SLOTS)) {
      expect(palette[slot]).toMatch(/^#[0-9a-f]{6}$/);
    }
    for (const char of Object.keys(BASE_PALETTE)) {
      expect(palette).toHaveProperty(char);
    }
    expect([0, 1, 2, 3]).toContain(hairStyle);
  });
});
