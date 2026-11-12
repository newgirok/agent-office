/**
 * 걷기 4방향 × 2프레임 — 설계 §5.2. 두 번째 프레임과 오른쪽 걷기는
 * `flipX`로 만든다(얼굴·몸이 좌우 대칭이라 머리 자리도 그대로).
 * `walk-up`은 뒷모습이라 `HAIR_STYLES_BACK`을 겹친다.
 */

import type { SpriteDef } from "../sprite.ts";
import { flipX } from "../sprite.ts";
import type { PoseArt } from "./frame.ts";
import {
  ARM_SIDE,
  HEAD_BACK,
  TORSO_BACK,
  TORSO_STAND,
  compose,
  face,
  hairAt,
} from "./frame.ts";

export type WalkPose = "walk-down" | "walk-up" | "walk-left" | "walk-right";

const HEAD = hairAt(4, 6);

/** 앞·뒤로 걸을 때 — 오른발을 든 다리. 반대 발은 좌우 뒤집기. */
const LEGS_STEP = [
  "....OZZZZZZZZZZO....",
  "....OZZZZOOZZZZO....",
  "....OZZZZOOWWWWO....",
  "....OWWWWO.OOOOO....",
  ".....OOOO...........",
];

/** 옆으로 걸을 때 — 다리를 앞뒤로 벌림 / 모음. */
const LEGS_STRIDE = [
  "....OZZZZZZZZZZO....",
  "...OZZZZOOOOZZZZO...",
  "..OZZZZO....OZZZZO..",
  ".OWWWWO......OWWWO..",
  ".OOOOO.......OOOO...",
];

const LEGS_PASS = [
  "....OZZZZZZZZZZO....",
  ".....OZZZZZZZZO.....",
  ".....OZZZZZZZZO.....",
  "....OWWWWWWWWWO.....",
  "....OOOOOOOOOOO.....",
];

/** 팔을 엇갈려 흔든다 — 왼팔은 한 칸 아래, 오른팔은 제자리. */
function stepping(
  torso: readonly string[],
  head: readonly string[],
): SpriteDef {
  return compose(
    [torso, 0, 16],
    [LEGS_STEP, 0, 21],
    [head, 4, 6],
    [ARM_SIDE, 2, 18],
    [ARM_SIDE, 15, 17],
  );
}

function pair(frame: SpriteDef): readonly SpriteDef[] {
  return [frame, flipX(frame)];
}

const WALK_LEFT: readonly SpriteDef[] = [
  compose(
    [TORSO_STAND, 0, 16],
    [LEGS_STRIDE, 0, 21],
    [face("left", "smile"), 4, 6],
    [ARM_SIDE, 2, 17],
    [ARM_SIDE, 15, 18],
  ),
  compose(
    [TORSO_STAND, 0, 16],
    [LEGS_PASS, 0, 21],
    [face("left", "smile"), 4, 6],
    [ARM_SIDE, 2, 17],
    [ARM_SIDE, 15, 17],
  ),
];

export const WALK_POSES: Readonly<Record<WalkPose, PoseArt>> = {
  "walk-down": {
    frames: pair(stepping(TORSO_STAND, face("open", "smile"))),
    heads: [HEAD, HEAD],
  },
  "walk-up": {
    frames: pair(stepping(TORSO_BACK, HEAD_BACK)),
    heads: [HEAD, HEAD],
  },
  "walk-left": {
    frames: WALK_LEFT,
    heads: [HEAD, HEAD],
  },
  "walk-right": {
    frames: WALK_LEFT.map(flipX),
    heads: [HEAD, HEAD],
  },
};
