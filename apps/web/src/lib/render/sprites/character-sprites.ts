/**
 * 캐릭터 그림 모음 — 설계 §3.2·§5.1. 그림 데이터는 `character/` 아래
 * 종류별 파일에 있고, 여기서 한 이름표로 모은다.
 *
 * 그리는 법(렌더러): 몸 프레임을 (발 위치 − `CHARACTER_FOOT`)에 놓고,
 * 그 위에 머리카락 `HAIR_STYLES[look.hairStyle]`(뒷모습 자세는
 * `HAIR_STYLES_BACK`)을 프레임 왼쪽 위 + `HEAD_OFFSETS[pose][frame]`에 겹친다.
 * 둘 다 같은 팔레트(`lookFor(key).palette`)로 굽는다.
 */

import type { Point } from "../office-layout.ts";
import type { SpriteDef } from "./sprite.ts";
import type { PoseArt } from "./character/frame.ts";
import type { RestPose } from "./character/rest-poses.ts";
import type { SitPose } from "./character/sit-poses.ts";
import type { StandPose } from "./character/stand-poses.ts";
import type { WalkPose } from "./character/walk.ts";
import { ICON_SPRITES } from "./character/icons.ts";
import { REST_POSES } from "./character/rest-poses.ts";
import { ROLE_ICON_SPRITES } from "./character/role-icons.ts";
import { SIT_POSES } from "./character/sit-poses.ts";
import { STAND_POSES } from "./character/stand-poses.ts";
import { WALK_POSES } from "./character/walk.ts";

export type Pose = SitPose | StandPose | WalkPose | RestPose;
export type { Icon } from "./character/icons.ts";

export {
  CHARACTER_FOOT,
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
} from "./character/frame.ts";
export { HAIR_STYLES, HAIR_STYLES_BACK } from "./character/hair.ts";
export { ICON_SPRITES } from "./character/icons.ts";
export { ROLE_ICON_SPRITES } from "./character/role-icons.ts";

/** 머리 위 아이콘 + 역할 아이콘을 `role-<이름>` key로 합친 한 맵(렌더러가 굽는 용도). */
export const MARK_SPRITES: Readonly<Record<string, SpriteDef>> = {
  ...ICON_SPRITES,
  ...Object.fromEntries(
    Object.entries(ROLE_ICON_SPRITES).map(([name, sprite]) => [
      `role-${name}`,
      sprite,
    ]),
  ),
};

const POSE_ART: Readonly<Record<Pose, PoseArt>> = {
  ...SIT_POSES,
  ...STAND_POSES,
  ...WALK_POSES,
  ...REST_POSES,
};

function mapPoses<T>(pick: (art: PoseArt) => T): Readonly<Record<Pose, T>> {
  const entries = Object.entries(POSE_ART).map(
    ([pose, art]) => [pose, pick(art)] as const,
  );
  return Object.fromEntries(entries) as Record<Pose, T>;
}

export const POSE_FRAMES: Readonly<Record<Pose, readonly SpriteDef[]>> =
  mapPoses((art) => art.frames);

export const HEAD_OFFSETS: Readonly<Record<Pose, readonly Point[]>> = mapPoses(
  (art) => art.heads,
);

/** 뒷모습 자세 — 이 자세들에는 `HAIR_STYLES_BACK`을 겹친다. */
export const BACK_VIEW_POSES: readonly Pose[] = ["walk-up", "stand-window"];
