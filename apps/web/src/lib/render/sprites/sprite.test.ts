import { describe, expect, it } from "vitest";
import type { Palette } from "./sprite.ts";
import { flipX, rectSprite, spriteToRgba, validateSprite } from "./sprite.ts";

describe("validateSprite", () => {
  const palette: Palette = { O: "#102030", F: "#405060" };

  it("정상 2x2 스프라이트는 문제가 없다", () => {
    const problems = validateSprite(
      "test",
      { width: 2, height: 2, rows: ["OF", "FO"] },
      palette,
    );
    expect(problems).toEqual([]);
  });

  it("줄 길이가 틀리면 줄 번호를 포함한 문제 1개를 돌려준다", () => {
    const problems = validateSprite(
      "test",
      { width: 2, height: 2, rows: ["OF", "F"] },
      palette,
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("test");
    expect(problems[0]).toContain("2");
  });

  it("팔레트에 없는 글자가 있으면 문제를 돌려준다", () => {
    const problems = validateSprite(
      "test",
      { width: 2, height: 2, rows: ["OZ", "FO"] },
      palette,
    );
    expect(problems.length).toBeGreaterThan(0);
  });
});

describe("spriteToRgba", () => {
  it("글자를 팔레트 색으로, '.'은 alpha 0으로 굽는다", () => {
    const rgba = spriteToRgba(
      { width: 2, height: 1, rows: ["O."] },
      { O: "#102030" },
    );
    expect(Array.from(rgba)).toEqual([16, 32, 48, 255, 0, 0, 0, 0]);
  });
});

describe("flipX", () => {
  it("각 줄을 좌우로 뒤집는다", () => {
    const flipped = flipX({ width: 2, height: 1, rows: ["AB"] });
    expect(flipped.rows).toEqual(["BA"]);
    expect(flipped.width).toBe(2);
    expect(flipped.height).toBe(1);
  });
});

describe("rectSprite", () => {
  it("높이가 2면 위아래 줄이 모두 테두리다", () => {
    const sprite = rectSprite(3, 2, "F", "O");
    expect(sprite.rows).toEqual(["OOO", "OOO"]);
  });

  it("높이가 3이면 가운데 줄 안쪽이 채움색이다", () => {
    const sprite = rectSprite(3, 3, "F", "O");
    expect(sprite.rows).toEqual(["OOO", "OFO", "OOO"]);
  });

  it("테두리 색 없이 부르면 전부 채움색이다", () => {
    const sprite = rectSprite(2, 2, "F");
    expect(sprite.rows).toEqual(["FF", "FF"]);
  });
});
