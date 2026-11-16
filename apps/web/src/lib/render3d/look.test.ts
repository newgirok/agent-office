/**
 * 외형 고르기 — 같은 key는 늘 같은 외형, 24명 안에서 외형 8가지 이상(Review Focus 4).
 */

import { describe, expect, it } from "vitest";
import { lookSeed } from "../render/character-look.ts";
import { CHARACTER_LOOKS } from "./asset-manifest.ts";
import { pickLook } from "./look.ts";

describe("pickLook", () => {
  it("같은 key는 두 번 불러도 같은 seed·같은 외형이다", () => {
    expect(lookSeed("s7:main")).toBe(lookSeed("s7:main"));
    expect(pickLook(lookSeed("s7:main"), CHARACTER_LOOKS)).toBe(
      pickLook(lookSeed("s7:main"), CHARACTER_LOOKS),
    );
  });

  it("key s1:main ~ s24:main 24개에서 서로 다른 외형이 8가지 이상 나온다", () => {
    const models = new Set<string>();
    for (let i = 1; i <= 24; i += 1) {
      const look = pickLook(lookSeed(`s${i}:main`), CHARACTER_LOOKS);
      if (look !== null) models.add(look.model);
    }
    expect(models.size).toBeGreaterThanOrEqual(8);
  });

  it("외형 목록이 비면 null이다", () => {
    expect(pickLook(lookSeed("a"), [])).toBeNull();
  });

  it("seed를 목록 길이로 나눈 나머지 칸을 고른다", () => {
    expect(pickLook(7, ["a", "b", "c"])).toBe("b");
    expect(pickLook(2 ** 32 - 1, ["a", "b"])).toBe("b");
  });
});
