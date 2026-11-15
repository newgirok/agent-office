import { describe, expect, it } from "vitest";
import { BASE_PALETTE } from "./palette.ts";
import { validateSprite } from "./sprite.ts";
import type { Icon, Pose } from "./character-sprites.ts";
import {
  CHARACTER_FOOT,
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
  HAIR_STYLES,
  HAIR_STYLES_BACK,
  HEAD_OFFSETS,
  ICON_SPRITES,
  MARK_SPRITES,
  POSE_FRAMES,
} from "./character-sprites.ts";

const POSES: readonly Pose[] = [
  "sit-think",
  "sit-read",
  "sit-type",
  "sit-watch",
  "sit-raise-hand",
  "sit-lean",
  "sit-lean-mug",
  "sit-slump",
  "stand-shelf",
  "stand-window",
  "stand-shred",
  "stand-mail",
  "stand-gesture",
  "stand",
  "walk-down",
  "walk-up",
  "walk-left",
  "walk-right",
  "sofa-rest",
];

const TWO_FRAME_POSES: readonly Pose[] = [
  "sit-type",
  "sit-raise-hand",
  "walk-down",
  "walk-up",
  "walk-left",
  "walk-right",
];

const ICONS: readonly Icon[] = [
  "alert",
  "check",
  "cross",
  "thought",
  "hourglass",
  "magnifier",
];

describe("POSE_FRAMES", () => {
  it("자세 18종이 모두 있고 프레임이 1개 이상이다", () => {
    expect(Object.keys(POSE_FRAMES).sort()).toEqual([...POSES].sort());
    for (const pose of POSES) {
      expect(POSE_FRAMES[pose].length).toBeGreaterThanOrEqual(1);
    }
  });

  it("타이핑·손 들기·걷기는 프레임이 2개다", () => {
    for (const pose of TWO_FRAME_POSES) {
      expect(POSE_FRAMES[pose]).toHaveLength(2);
    }
  });

  it("모든 프레임이 형식 검사를 통과하고 같은 틀 크기다", () => {
    for (const pose of POSES) {
      POSE_FRAMES[pose].forEach((frame, index) => {
        expect(validateSprite(`${pose}#${index}`, frame, BASE_PALETTE)).toEqual(
          [],
        );
        expect(frame.width).toBe(CHARACTER_WIDTH);
        expect(frame.height).toBe(CHARACTER_HEIGHT);
      });
    }
  });

  it("발 기준점이 틀 안에 있다", () => {
    expect(CHARACTER_FOOT.x).toBeGreaterThanOrEqual(0);
    expect(CHARACTER_FOOT.x).toBeLessThan(CHARACTER_WIDTH);
    expect(CHARACTER_FOOT.y).toBeGreaterThanOrEqual(0);
    expect(CHARACTER_FOOT.y).toBeLessThan(CHARACTER_HEIGHT);
  });
});

describe("머리 부품", () => {
  it("앞·뒷머리가 4종씩 있고 형식 검사를 통과한다", () => {
    expect(HAIR_STYLES).toHaveLength(4);
    expect(HAIR_STYLES_BACK).toHaveLength(4);
    [...HAIR_STYLES, ...HAIR_STYLES_BACK].forEach((hair, index) => {
      expect(validateSprite(`hair#${index}`, hair, BASE_PALETTE)).toEqual([]);
    });
  });

  it("HEAD_OFFSETS가 모든 자세·프레임에 있고 머리가 틀 안에 놓인다", () => {
    const hair = HAIR_STYLES[0];
    if (hair === undefined) throw new Error("머리 부품 없음");
    for (const pose of POSES) {
      const offsets = HEAD_OFFSETS[pose];
      expect(offsets).toHaveLength(POSE_FRAMES[pose].length);
      for (const offset of offsets) {
        expect(offset.x).toBeGreaterThanOrEqual(0);
        expect(offset.y).toBeGreaterThanOrEqual(0);
        expect(offset.x + hair.width).toBeLessThanOrEqual(CHARACTER_WIDTH);
        expect(offset.y + hair.height).toBeLessThanOrEqual(CHARACTER_HEIGHT);
      }
    }
  });
});

describe("ICON_SPRITES", () => {
  it("아이콘 6종이 모두 있고 형식 검사를 통과한다", () => {
    expect(Object.keys(ICON_SPRITES).sort()).toEqual([...ICONS].sort());
    for (const icon of ICONS) {
      expect(validateSprite(icon, ICON_SPRITES[icon], BASE_PALETTE)).toEqual(
        [],
      );
    }
  });

  it("기다림은 막힘과 같은 11×11 노랑 배지 — 진갈 외곽선·느낌표", () => {
    const { alert, cross } = ICON_SPRITES;
    expect([alert.width, alert.height]).toEqual([11, 11]);
    expect([alert.width, alert.height]).toEqual([cross.width, cross.height]);
    const pixels = new Set(alert.rows.join(""));
    expect([...pixels].sort()).toEqual([".", "J", "O"]);
  });

  it("끝남 배지는 기다림보다 작고 차분한 세이지 초록", () => {
    const { alert, check } = ICON_SPRITES;
    expect(check.width).toBeLessThan(alert.width);
    expect(check.height).toBeLessThan(alert.height);
    const body = check.rows.join("");
    expect(body).toContain("G");
    expect(body).not.toContain("V");
  });
});

describe("MARK_SPRITES", () => {
  it("머리 위 아이콘 6개 + 역할 아이콘 8개가 role-<이름> key로 모두 있다", () => {
    expect(Object.keys(MARK_SPRITES)).toHaveLength(6 + 8);
    expect(MARK_SPRITES.alert).toBeDefined();
    expect(MARK_SPRITES["role-crown"]).toBeDefined();
    expect(MARK_SPRITES["role-ring"]).toBeDefined();
  });
});

describe("sofa-rest 다리 이어짐", () => {
  it("몸통 첫 줄(13)부터 다리 끝 줄(21)까지 가운데 열에 빈 줄이 없다", () => {
    const frame = POSE_FRAMES["sofa-rest"][0];
    if (frame === undefined) throw new Error("sofa-rest 프레임 없음");
    for (let row = 13; row <= 21; row += 1) {
      const center = frame.rows[row]?.slice(6, 14) ?? "";
      expect(center).toMatch(/[^.]/u);
    }
  });
});
