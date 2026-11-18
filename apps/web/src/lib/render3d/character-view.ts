/**
 * 캐릭터 한 명(3D) — 사람 모델을 `CHARACTER_HEIGHT`로 맞춰 프레임 자리에 세우고, 자세마다
 * 클립(`clip-table.ts`)을 0.25초에 섞어 바꾼다. 앉으면 몸을 좌판 높이로(초당 6), 몸 방향은
 * 최단 각으로(초당 10) 보간한다. 모델이 없으면 seed 색 캡슐로 대체하고, 모르는 자세·
 * 클립에도 던지지 않는다(Review Focus 1·5).
 *
 * 앉은 자세는 하체(root·다리) 트랙을 앉은 대기 클립에서 가져와 윗몸 클립과 합친다. 그림자는
 * 드리우지 않고 발밑 블롭(`character-parts.ts`)을 깐다. 복제한 골격(뼈 텍스처)은 dispose에서 놓는다.
 * 역할 모자(`role-hats.ts`)는 모델이 있을 때만 — 뼈에 기준점을 붙이고 dispose에서 뗀다.
 */

import {
  type AnimationAction,
  AnimationClip,
  AnimationMixer,
  Box3,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  Group,
  type KeyframeTrack,
  LoopOnce,
  LoopRepeat,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type Skeleton,
  SkinnedMesh,
  Vector3,
} from "three";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import type { CharacterFrame } from "../render/director.ts";
import {
  isSeatedPose,
  type Pose,
  type RoleIcon,
} from "../render/frame-kinds.ts";
import { worldOf } from "../render/view-fit.ts";
import { CHARACTER_HEIGHT } from "../render/world-heights.ts";
import { BLOB_Y, blobMesh } from "./character-parts.ts";
import {
  type ClipChoice,
  poseYaw,
  resolveClip,
  rootHeight,
  SEATED_IDLE_CLIPS,
} from "./clip-table.ts";
import { type HatRack, hatKindOf } from "./role-hats.ts";

export interface CharacterView {
  readonly object: Object3D;
  apply(frame: CharacterFrame, dt: number): void;
  dispose(): void;
}

export interface CharacterSource {
  readonly model: Object3D;
  readonly recolor: Readonly<Record<string, string>>;
}

const HEIGHT_RATE = 6;
const YAW_RATE = 10;
const FADE_SECONDS = 0.25;
const LOWER_BODY = ["root", "leg-left", "leg-right"]; // Kenney 골격 하체 — 앉으면 sit에서
function isMesh(
  object: Object3D,
): object is Mesh<BufferGeometry, Material | Material[]> {
  return object instanceof Mesh;
}

interface Body {
  readonly root: Object3D;
  dispose(): void;
}

function capsule(seed: number): Body {
  const radius = CHARACTER_HEIGHT * 0.2;
  const geometry = new CapsuleGeometry(radius, CHARACTER_HEIGHT - radius * 2);
  geometry.translate(0, CHARACTER_HEIGHT / 2, 0);
  const color = new Color().setHSL((seed % 360) / 360, 0.45, 0.55);
  const material = new MeshStandardMaterial({ color, roughness: 0.8 });
  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return { root: new Mesh(geometry, material), dispose };
}

/** recolor에 이름이 있는 재질만 복제해 칠한다(복제본은 `owned`에 — 이 캐릭터가 놓는다). */
function recolored(m: Material, source: CharacterSource, owned: Material[]) {
  const hex = Object.hasOwn(source.recolor, m.name)
    ? source.recolor[m.name]
    : undefined;
  if (hex === undefined || !(m instanceof MeshStandardMaterial)) return m;
  const copy = m.clone();
  copy.color.set(hex);
  owned.push(copy);
  return copy;
}

/** 모델 복제(골격 포함) → 키 맞춤 → recolor 재질만 복제해 칠함. 모양·재질은 원본과 공유. */
function fitted(source: CharacterSource): Body {
  const root = cloneSkinned(source.model);
  root.updateMatrixWorld(true);
  const height = new Box3().setFromObject(root).getSize(new Vector3()).y;
  if (height > 0) root.scale.setScalar(CHARACTER_HEIGHT / height);
  const owned: Material[] = [];
  // 복제 골격 — SkeletonUtils.clone이 SkinnedMesh마다 새로 만들고, 첫 그리기 때 뼈 텍스처를 올린다.
  const skeletons = new Set<Skeleton>();
  root.traverse((object) => {
    if (object instanceof SkinnedMesh) skeletons.add(object.skeleton);
    if (!isMesh(object)) return;
    // 앉기·손 들기로 바인드 포즈 경계를 벗어나도 잘리지 않게.
    object.frustumCulled = false;
    object.material = Array.isArray(object.material)
      ? object.material.map((m) => recolored(m, source, owned))
      : recolored(object.material, source, owned);
  });
  const dispose = () => {
    for (const material of owned) material.dispose();
    for (const skeleton of skeletons) skeleton.dispose();
  };
  return { root, dispose };
}

function isLowerBody(track: KeyframeTrack): boolean {
  return LOWER_BODY.includes(track.name.slice(0, track.name.lastIndexOf(".")));
}

/** 이름 → 클립, 앉은 자세면 하체를 앉은 대기 클립으로 바꾼 클립(만든 것은 다시 씀). */
function clipLibrary(clips: readonly AnimationClip[]) {
  const byName = new Map(clips.map((clip) => [clip.name, clip]));
  const sitBase = SEATED_IDLE_CLIPS.map((n) => byName.get(n)).find(Boolean);
  const seated = new Map<string, AnimationClip>();
  return {
    available: new Set(byName.keys()) as ReadonlySet<string>,
    clipFor(choice: ClipChoice, sitting: boolean): AnimationClip | null {
      const clip = byName.get(choice.clip) ?? null;
      if (clip === null || !sitting || !sitBase || clip === sitBase) {
        return clip;
      }
      const made = seated.get(clip.name);
      if (made !== undefined) return made;
      const joined = new AnimationClip(`${clip.name}@sit`, clip.duration, [
        ...clip.tracks.filter((track) => !isLowerBody(track)),
        ...sitBase.tracks.filter(isLowerBody),
      ]);
      seated.set(clip.name, joined);
      return joined;
    },
  };
}

export function createCharacterView(
  source: CharacterSource | null,
  clips: readonly AnimationClip[],
  options: {
    readonly reducedMotion: boolean;
    readonly seed: number;
    readonly role?: RoleIcon;
    readonly hats?: HatRack;
  },
): CharacterView {
  const body = source === null ? capsule(options.seed) : fitted(source);
  const kind = options.role === undefined ? null : hatKindOf(options.role);
  const takeOffHat =
    source === null || kind === null
      ? null
      : (options.hats?.wear(body.root, kind) ?? null);
  const shadow = blobMesh();
  const object = new Group();
  object.add(body.root, shadow);
  const mixer = new AnimationMixer(body.root);
  const library = clipLibrary(clips);
  let pose: Pose | null = null;
  let action: AnimationAction | null = null;
  let placed = false;

  function play(next: Pose): void {
    const choice = resolveClip(next, library.available);
    const clip =
      choice === null ? null : library.clipFor(choice, isSeatedPose(next));
    if (choice === null || clip === null) {
      action?.stop(); // 바인드 포즈
      action = null;
      return;
    }
    const nextAction = mixer.clipAction(clip);
    if (nextAction === action) return;
    nextAction.reset();
    nextAction.setLoop(choice.loop ? LoopRepeat : LoopOnce, Infinity);
    nextAction.clampWhenFinished = !choice.loop;
    if (choice.hold !== undefined) {
      nextAction.time = choice.hold;
      nextAction.paused = true;
    }
    nextAction.play();
    if (action !== null) {
      // 움직임 줄이기면 섞지 않고 바로 — 믹서 시간이 흐르지 않아 섞기가 끝나지 않는다.
      if (options.reducedMotion) action.stop();
      else nextAction.crossFadeFrom(action, FADE_SECONDS, false);
    }
    action = nextAction;
  }

  return {
    object,
    apply(frame, dt) {
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      const targetY = rootHeight(frame.pose);
      const targetYaw = poseYaw(frame.pose, frame);
      if (placed) {
        object.position.y +=
          (targetY - object.position.y) * Math.min(1, step * HEIGHT_RATE);
        const turn = targetYaw - object.rotation.y; // 최단 각으로
        object.rotation.y +=
          Math.atan2(Math.sin(turn), Math.cos(turn)) *
          Math.min(1, step * YAW_RATE);
      } else {
        placed = true;
        object.position.y = targetY;
        object.rotation.y = targetYaw;
      }
      const at = worldOf(frame);
      object.position.x = at.x;
      object.position.z = at.z;
      shadow.position.y = BLOB_Y - object.position.y; // 몸이 떠도 블롭은 바닥에
      if (frame.pose !== pose) {
        pose = frame.pose;
        play(frame.pose);
      }
      mixer.update(options.reducedMotion ? 0 : step);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(body.root);
      takeOffHat?.();
      body.dispose();
      object.clear();
    },
  };
}
