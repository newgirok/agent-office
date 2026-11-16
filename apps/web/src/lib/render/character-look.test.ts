import { describe, expect, it } from "vitest";
import { lookSeed } from "./character-look.ts";

describe("lookSeed", () => {
  it("같은 key는 같은 seed다", () => {
    expect(lookSeed("s1")).toBe(lookSeed("s1"));
  });

  it("seed는 0 ~ 2³²−1 정수다", () => {
    for (const key of ["", "s1", "session-19:agent", "가나다"]) {
      const seed = lookSeed(key);
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(2 ** 32 - 1);
    }
  });

  it("서로 다른 key 20개의 seed가 모두 다르다(비슷한 key도 고르게 퍼짐)", () => {
    const seeds = new Set<number>();
    for (let index = 0; index < 20; index += 1) {
      seeds.add(lookSeed(`session-${index}:agent`));
    }
    expect(seeds.size).toBe(20);
  });
});
