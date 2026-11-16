/**
 * 캐릭터 프레임이 쓰는 이름들 — 자세·머리 위 아이콘·역할 아이콘·모니터 화면. 렌더러를
 * 모른다(three 없음). 4단계 `sprites/` 안 유니온과 같은 글자 그대로라 서로 호환된다
 * (`sprites/`는 Task 8에서 폴더째 지운다).
 */

export type SitPose =
  | "sit-think"
  | "sit-read"
  | "sit-type"
  | "sit-watch"
  | "sit-raise-hand"
  | "sit-lean"
  | "sit-lean-mug"
  | "sit-slump";

export type StandPose =
  | "stand-shelf"
  | "stand-window"
  | "stand-shred"
  | "stand-mail"
  | "stand-gesture"
  | "stand";

export type WalkPose = "walk-down" | "walk-up" | "walk-left" | "walk-right";

export type RestPose = "sofa-rest";

export type Pose = SitPose | StandPose | WalkPose | RestPose;

export type Icon =
  "alert" | "check" | "cross" | "thought" | "hourglass" | "magnifier";

export type RoleIcon =
  | "crown"
  | "hammer"
  | "glasses"
  | "shield"
  | "compass"
  | "set-square"
  | "book"
  | "ring";

export type MonitorScreen =
  "off" | "on" | "text" | "progress" | "check" | "alert" | "error";

export const POSES: readonly Pose[] = [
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

/** 앉은 자세 — 책상 의자(`sit-*`)·소파(`sofa-rest`). */
export function isSeatedPose(pose: Pose): boolean {
  return pose === "sofa-rest" || pose.startsWith("sit-");
}
