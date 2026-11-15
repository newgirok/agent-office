/**
 * 쉬기 자세 — 설계 §3.1("쉬러 가기"). 소파에 앉아 쉬는 모습이라 책상 자세와
 * 달리 다리가 책상에 가려지지 않고 앞으로 보인다. 틀·발 기준점은 다른
 * 자세와 같다(20×26, `CHARACTER_FOOT`) — 소파 앉는 면에 엉덩이를 걸친
 * 자세로 그려서 렌더러가 그대로 소파 칸에 놓을 수 있게 한다.
 */

import type { SpriteDef } from "../sprite.ts";
import type { PoseArt } from "./frame.ts";
import {
  ARM_SIDE,
  LEGS_STAND,
  TORSO_SIT,
  compose,
  face,
  hairAt,
} from "./frame.ts";

export type RestPose = "sofa-rest";

const HEAD = hairAt(4, 3);

/**
 * 소파에 기대앉아 눈을 감고 쉬는 모습 — 다리가 앞으로 뻗어 보인다.
 * `TORSO_SIT`(13~16행) 바로 아래 17행부터 `LEGS_STAND`(17~21행)를 이어 붙여
 * 몸통과 다리 사이에 빈 줄이 생기지 않게 한다(리뷰 수정 1).
 */
const SOFA_REST: SpriteDef = compose(
  [TORSO_SIT, 0, 13],
  [LEGS_STAND, 0, 17],
  [face("closed", "smile"), 4, 3],
  [ARM_SIDE, 2, 14],
  [ARM_SIDE, 15, 14],
);

export const REST_POSES: Readonly<Record<RestPose, PoseArt>> = {
  "sofa-rest": {
    frames: [SOFA_REST],
    heads: [HEAD],
  },
};
