/**
 * 선 자세 6종 — 설계 §5.1(책상 밖 구역). 발바닥은 25번째 줄.
 * `stand-window`만 뒷모습(창밖 보기)이라 `HAIR_STYLES_BACK`을 겹친다.
 */

import type { SpriteDef } from "../sprite.ts";
import type { Eyes, Layer, Mouth, PoseArt } from "./frame.ts";
import {
  ARM_SIDE,
  HEAD_BACK,
  LEGS_STAND,
  TORSO_BACK,
  TORSO_STAND,
  armUp,
  compose,
  face,
  hairAt,
} from "./frame.ts";

export type StandPose =
  | "stand-shelf"
  | "stand-window"
  | "stand-shred"
  | "stand-mail"
  | "stand-gesture"
  | "stand";

const HEAD = hairAt(4, 6);

/** 선 몸 + 얼굴(4, 6) + 덧그릴 부품. 팔은 `extra`로. */
function standing(eyes: Eyes, mouth: Mouth, ...extra: Layer[]): SpriteDef {
  return compose(
    [TORSO_STAND, 0, 16],
    [LEGS_STAND, 0, 21],
    [face(eyes, mouth), 4, 6],
    ...extra,
  );
}

const LEFT_ARM: Layer = [ARM_SIDE, 2, 17];
const RIGHT_ARM: Layer = [ARM_SIDE, 15, 17];

/** 두 손으로 펼쳐 든 책(러스트 표지) — 책장에서 꺼내 훑어보기. */
const BOOK_OPEN = [
  ".OOOOOOOOOO.",
  "OKPTTPPTTPKO",
  "OKPPPOOPPPKO",
  "ORRRRRRRRRRO",
  ".OOOOOOOOOO.",
];

const ENVELOPE = ["OOOOOO", "OOPPOO", "OPOOPO", "OPPPPO", "OOOOOO"];

/** 파쇄기(왼쪽)에 넣으려고 내민 서류와 팔. */
const PAPER_SHEET = [
  "OOOOO",
  "OPPPO",
  "OPTPO",
  "OPPPO",
  "OPTPO",
  "OPPPO",
  "OOOOO",
];
const ARM_FORWARD = ["OOOOO", "OKSsO", "OOOOO"];

/** 손바닥을 펴서 옆을 가리키는 오른팔. */
const ARM_PRESENT = ["...OO", "OOOKO", "sSSKO", "OOOOO"];

/** 허리에 짚은 왼팔(팔꿈치가 바깥으로). */
const ARM_HIP = [".OsO", "OsO.", "OsO.", ".OKO", "..OO"];

/** 뒷짐 — 두 팔이 허리 뒤에서 만난다. */
const ARMS_BEHIND = [
  "..OsO..........OsO..",
  "..OsO..........OsO..",
  "..OOsO........OsOO..",
  "....OssssKKssssO....",
  "....OOOOOOOOOOOO....",
];

export const STAND_POSES: Readonly<Record<StandPose, PoseArt>> = {
  stand: {
    frames: [standing("open", "smile", LEFT_ARM, RIGHT_ARM)],
    heads: [HEAD],
  },
  "stand-shelf": {
    frames: [standing("down", "flat", [BOOK_OPEN, 4, 17])],
    heads: [HEAD],
  },
  "stand-mail": {
    frames: [
      standing("up", "smile", LEFT_ARM, [armUp(10), 15, 3], [ENVELOPE, 14, 0]),
    ],
    heads: [HEAD],
  },
  "stand-shred": {
    frames: [
      standing(
        "left",
        "flat",
        [PAPER_SHEET, 0, 14],
        [ARM_FORWARD, 2, 18],
        RIGHT_ARM,
      ),
    ],
    heads: [HEAD],
  },
  "stand-gesture": {
    frames: [
      standing("right", "open", [ARM_HIP, 1, 17], [ARM_PRESENT, 15, 16]),
    ],
    heads: [HEAD],
  },
  "stand-window": {
    frames: [
      compose(
        [TORSO_BACK, 0, 16],
        [LEGS_STAND, 0, 21],
        [HEAD_BACK, 4, 6],
        [ARMS_BEHIND, 0, 17],
      ),
    ],
    heads: [HEAD],
  },
};
