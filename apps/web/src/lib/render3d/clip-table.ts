/**
 * 자세 → 클립 표(설계 §5.3)·몸 방향·앉기 높이 — three를 모른다. 클립 이름은 Kenney Mini
 * Characters의 `CHARACTER_CLIPS`. 표에 없거나 모델에 없는 클립이면 앉은 자세는 앉은 대기,
 * 그다음 대기 클립, 그마저 없으면 null(바인드 포즈) — 던지지 않는다(Review Focus 5).
 *
 * 앉은 자세는 그리는 쪽(`character-view.ts`)이 하체(root·다리)를 앉은 대기 클립에서 가져와
 * 윗몸 클립과 합친다 — 그래서 선 클립(고개 젓기·끄덕임·손 뻗기)도 의자에 앉은 채 쓴다.
 * 모델 앞면은 +z라(Task 2 확인) 방향은 `facingYaw` 그대로다.
 */

import { isSeatedPose, type Pose } from "../render/frame-kinds.ts";
import type { Point } from "../render/office-layout.ts";
import { DESK_SEAT_HEIGHT, SOFA_SEAT_HEIGHT } from "../render/world-heights.ts";
import { type Facing, facingYaw, SEATED_FACING } from "./office-props.ts";

export interface ClipChoice {
  readonly clip: string;
  readonly loop: boolean;
  /** 있으면 클립을 이 시각(초)에 멈춘 한 자세로 쓴다 — 동작 가운데 한 순간만 필요할 때. */
  readonly hold?: number;
}

function loop(clip: string): ClipChoice {
  return { clip, loop: true };
}

/** 앉은 대기 클립 후보 — 앉은 자세의 하체도 여기서 가져온다. */
export const SEATED_IDLE_CLIPS: readonly string[] = ["sit"];
/** 대기 클립 후보 — 모든 자세의 마지막 대체. */
const IDLE_CLIPS: readonly string[] = ["idle"];

/**
 * 손 들기 — 전용 클립이 없다. `attack-melee-left`는 0.19초에 왼팔이 머리 위(손끝이 거의 위)에
 * 있어 그 순간에 멈추면 손을 번쩍 든 자세다. 왼팔인 까닭: 앉으면 서쪽을 보므로 왼팔이 카메라
 * (남동) 쪽 — 오른팔은 큰 머리에 가려 안 보였다(스크린숏 확인). 없으면 팔을 앞으로 든
 * `holding-left`(가장 가까운 정지 자세).
 */
const RAISE_HAND: ClipChoice = {
  clip: "attack-melee-left",
  loop: true,
  hold: 0.19,
};

/** 손을 앞으로 뻗어 만지기 — 책장·파쇄기·우편함, 책상에서 서류 넘기기. */
const REACH = loop("interact-right");
const WALK = loop("walk");
/** 서서·앉아 숨쉬기(팔·고개가 살짝 움직임). */
const IDLE = loop("idle");
/** 가만히 앉음 — 움직임 없는 정지 자세. */
const SIT = loop("sit");

export const POSE_CLIPS: Readonly<Record<Pose, readonly ClipChoice[]>> = {
  "sit-type": [loop("drive")], // 앉아 두 팔을 앞으로 — 타이핑에 가장 가까움
  "sit-read": [REACH, loop("drive")], // 손을 뻗어 넘기며 읽기
  "sit-watch": [SIT], // 실행을 지켜봄 — 가만히
  "sit-think": [IDLE], // 앉아 숨쉬며 생각
  "sit-raise-hand": [RAISE_HAND, loop("holding-left")], // 기다림
  "sit-lean": [IDLE], // 한가함 — 앉아 숨쉬기
  // 끝남 — 엄지척이 없어 끄덕임(기쁨). 한 번만 하고 끝 자세에서 멈춘다(쉬기 전까지 반복 안 함).
  "sit-lean-mug": [{ clip: "emote-yes", loop: false }],
  "sit-slump": [loop("emote-no")], // 막힘 — 고개 젓기, 해결 전까지 알리게 반복
  "sofa-rest": [IDLE], // 소파에서 숨쉬며 쉼
  "stand-shelf": [REACH],
  "stand-window": [IDLE], // 창밖을 봄
  "stand-shred": [REACH],
  "stand-mail": [REACH],
  "stand-gesture": [REACH, loop("holding-right")], // 회의실 손짓
  stand: [IDLE],
  "walk-down": [WALK],
  "walk-up": [WALK],
  "walk-left": [WALK],
  "walk-right": [WALK],
};

export function resolveClip(
  pose: Pose,
  available: ReadonlySet<string>,
): ClipChoice | null {
  const listed = Object.hasOwn(POSE_CLIPS, pose) ? POSE_CLIPS[pose] : [];
  const fallbacks = [
    ...(isSeatedPose(pose) ? SEATED_IDLE_CLIPS : []),
    ...IDLE_CLIPS,
  ].map(loop);
  return (
    [...listed, ...fallbacks].find((choice) => available.has(choice.clip)) ??
    null
  );
}

/** 자세별로 보는 쪽 — 책상 앉기·회의실 손짓·서기는 `poseYaw`가 따로 정한다. */
const POSE_FACING: Partial<Record<Pose, Facing>> = {
  "sofa-rest": "south",
  "stand-shelf": "north",
  "stand-window": "north",
  "stand-mail": "north",
  "stand-shred": "west",
  "walk-down": "south",
  "walk-up": "north",
  "walk-left": "west",
  "walk-right": "east",
};

/** 회의 탁자 가운데 y(논리 px, `office-props.ts`의 회의실) — 뒤 칸은 남쪽, 앞 칸은 북쪽을 본다. */
const MEETING_TABLE_Y = 90;
/** 카메라 쪽(남동) — 서 있으면 얼굴이 보이게. */
const TOWARD_CAMERA = Math.PI / 4;

export function poseYaw(pose: Pose, at: Point): number {
  if (pose !== "sofa-rest" && isSeatedPose(pose)) {
    return facingYaw(SEATED_FACING);
  }
  if (pose === "stand-gesture") {
    return facingYaw(at.y < MEETING_TABLE_Y ? "south" : "north");
  }
  const facing = Object.hasOwn(POSE_FACING, pose)
    ? POSE_FACING[pose]
    : undefined;
  return facing === undefined ? TOWARD_CAMERA : facingYaw(facing);
}

/** 몸 기준점 y — 책상 의자·소파 좌판, 그 밖은 바닥. */
export function rootHeight(pose: Pose): number {
  if (pose === "sofa-rest") return SOFA_SEAT_HEIGHT;
  return isSeatedPose(pose) ? DESK_SEAT_HEIGHT : 0;
}
