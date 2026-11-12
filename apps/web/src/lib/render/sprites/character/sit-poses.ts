/**
 * 앉은 자세 8종 — 설계 §5.1. 책상 뒤에 앉아 화면(아래) 쪽을 본다.
 *
 * 18번째 줄(책상 뒤 모서리)부터는 책상 위에 올린 팔·손·서류만 있다.
 * 모니터는 틀 왼쪽(0~3칸)에 겹치므로 몸은 4칸부터 그린다.
 * 시험판 교훈: 턱 괴기·기대앉기는 타이핑과 실루엣이 확실히 달라야 한다.
 */

import type { SpriteDef } from "../sprite.ts";
import type { Eyes, Layer, Mouth, PoseArt } from "./frame.ts";
import {
  ARM_SIDE,
  HAND,
  TORSO_SIT,
  armUp,
  compose,
  face,
  hairAt,
} from "./frame.ts";

export type SitPose =
  | "sit-think"
  | "sit-read"
  | "sit-type"
  | "sit-watch"
  | "sit-raise-hand"
  | "sit-lean"
  | "sit-lean-mug"
  | "sit-slump";

const HEAD = hairAt(4, 4);

/** 바른 자세: 몸통 + 얼굴(4, 4) + 덧그릴 부품. */
function upright(eyes: Eyes, mouth: Mouth, ...extra: Layer[]): SpriteDef {
  return compose([TORSO_SIT, 0, 14], [face(eyes, mouth), 4, 4], ...extra);
}

/** 두 손으로 든 서류(가슴 앞, 턱 아래). */
const PAPER_HELD = [
  ".OOOOOOOOOO.",
  ".OPPPPPPPPO.",
  "OKPTTTTTPPKO",
  "OKPPPPPPPPKO",
  ".OPTTTTPPPO.",
  ".OPPPPPPPPO.",
  ".OOOOOOOOOO.",
];

/**
 * 턱 괴기 — 두 주먹으로 턱을 받치고 팔꿈치는 책상 양쪽에. 팔뚝이 V자를
 * 그려 손이 자판에 있는 타이핑과 실루엣이 다르다(한 팔만 세우면 넥타이처럼
 * 보였다 — 첫 스크린숏 교훈).
 */
const CHIN_FISTS = [
  "...OOOOOOOO...",
  "...OKKOOKKO...",
  "...OKKOOKKO...",
  "..OSsO..OsSO..",
  ".OSsO....OsSO.",
  ".OSsO....OsSO.",
  "OSsO......OsSO",
  "OOOO......OOOO",
];

/** 뒤로 뺀 의자 — 등받이가 높이 보이고 팔걸이가 있다. 붙박이 의자를 덮는다. */
const PULLED_CHAIR = [
  ".OOOOOOOOOOOOOOOO.",
  "OTTTTTTTTTTTTTTTTO",
  ...Array.from({ length: 8 }, () => "OZZZZZZZZZZZZZZZZO"),
  "OXXXXXXXXXXXXXXXXO",
  "OOOOOOOOOOOOOOOOOO",
  "OTTO..........OTTO",
  "OOOO..........OOOO",
];

/** 기대앉은 몸 — 얼굴 아래로 무릎(바지)까지 보인다. */
const LEAN_BODY = [
  "...OOSSSSKKSSSSOO...",
  "...OsSSSSSSSSSSsO...",
  "...OsSSSSSSSSSSsO...",
  "...OZZZZZZZZZZZZO...",
  "...OZZZZZOOZZZZZO...",
];

const MUG_HELD = [
  "..OOOOOO..",
  ".OOWWWWOO.",
  "OKOccccOKO",
  "OKOccccOKO",
  ".OOOOOOOO.",
];

const LEAN_HEAD = hairAt(4, 3);

function leaning(eyes: Eyes, ...extra: Layer[]): SpriteDef {
  return compose(
    [PULLED_CHAIR, 1, 4],
    [LEAN_BODY, 0, 13],
    [face(eyes, "smile"), 4, 3],
    ...extra,
  );
}

/** 엎드리기 — 둥근 등 위로 얼굴을 팔베개에 댄다. */
const HUNCH = [
  "....OOOOOOOOOOOO....",
  "...OsSSSSSSSSSSsO...",
  ...Array.from({ length: 5 }, () => "..OsSSSSSSSSSSSSsO.."),
];

const ARMS_PILLOW = [
  ".OOOOOOOOOOOOOOOO.",
  "OsSSSSSKOOKSSSSSsO",
  ".OOOOOOOOOOOOOOOO.",
];

export const SIT_POSES: Readonly<Record<SitPose, PoseArt>> = {
  "sit-type": {
    frames: [
      upright("down", "smile", [HAND, 4, 18], [HAND, 12, 17]),
      upright("down", "smile", [HAND, 4, 17], [HAND, 12, 18]),
    ],
    heads: [HEAD, HEAD],
  },
  "sit-raise-hand": {
    frames: [
      upright("open", "open", [HAND, 4, 18], [armUp(12), 15, 0]),
      upright("open", "open", [HAND, 4, 18], [armUp(11, true), 15, 1]),
    ],
    heads: [HEAD, HEAD],
  },
  "sit-think": {
    frames: [upright("up", "flat", [CHIN_FISTS, 3, 13])],
    heads: [HEAD],
  },
  "sit-read": {
    frames: [upright("down", "flat", [PAPER_HELD, 4, 13])],
    heads: [HEAD],
  },
  "sit-watch": {
    frames: [upright("left", "flat")],
    heads: [HEAD],
  },
  "sit-lean": {
    frames: [leaning("open", [ARM_SIDE, 2, 13], [ARM_SIDE, 15, 13])],
    heads: [LEAN_HEAD],
  },
  "sit-lean-mug": {
    frames: [leaning("happy", [MUG_HELD, 5, 13])],
    heads: [LEAN_HEAD],
  },
  "sit-slump": {
    frames: [
      compose(
        [HUNCH, 0, 11],
        [face("closed", "flat"), 4, 10],
        [ARMS_PILLOW, 1, 19],
      ),
    ],
    heads: [hairAt(4, 10)],
  },
};
