/**
 * 역할 모자 테스트 도구 — Kenney Mini Characters 골격을 닮은 가짜 모델(뼈 이름·
 * 바인드 위치·`head-mesh`·`body-mesh` 상자 크기는 `character-male-a.glb` 값)과 머리·
 * 몸·두 팔을 움직이는 클립. 테스트에서만 쓴다.
 */

import {
  AnimationClip,
  Bone,
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  type Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
} from "three";
import type { CharacterFrame } from "../render/director.ts";

export function isInstanced(o: Object3D): o is InstancedMesh {
  return o instanceof InstancedMesh;
}

export function isMesh(o: Object3D): o is Mesh {
  return o instanceof Mesh;
}

function bone(name: string, x: number, y: number, z: number): Bone {
  const made = new Bone();
  made.name = name;
  made.position.set(x, y, z);
  return made;
}

/** root → torso → head·arm-left·arm-right, 상자 둘(몸·머리). 키 0.671. */
export function kenneyLikeModel(): Object3D {
  const model = new Group();
  const root = bone("root", 0, 0, 0);
  const torso = bone("torso", 0, 0.176, -0.029);
  torso.add(
    bone("head", 0, 0.167, 0.026),
    bone("arm-left", 0.1, 0.112, 0.011),
    bone("arm-right", -0.1, 0.112, 0.011),
  );
  root.add(torso);
  const material = new MeshStandardMaterial({ name: "colormap" });
  const body = new Mesh(
    new BoxGeometry(0.768, 0.368, 0.27).translate(0, 0.184, -0.028),
    material,
  );
  body.name = "body-mesh";
  const head = new Mesh(
    new BoxGeometry(0.454, 0.328, 0.34).translate(0, 0.507, -0.002),
    material,
  );
  head.name = "head-mesh";
  model.add(root, body, head);
  return model;
}

function turn(x: number, y: number, z: number, angle: number): number[] {
  const axis = new Vector3(x, y, z).normalize();
  return new Quaternion().setFromAxisAngle(axis, angle).toArray();
}

/** 머리를 끄덕·돌리고, 몸을 옮기고, 두 팔을 내리는 1초 클립. */
export function movingClip(name: string): AnimationClip {
  return new AnimationClip(name, 1, [
    new QuaternionKeyframeTrack(
      "head.quaternion",
      [0, 0.5, 1],
      [...turn(1, 0, 0, 0), ...turn(0, 1, 1, 0.6), ...turn(1, 0, 0, -0.4)],
    ),
    new NumberKeyframeTrack(
      "torso.position",
      [0, 1],
      [0, 0.176, -0.029, 0.2, 0.3, 0.1],
    ),
    new QuaternionKeyframeTrack(
      "arm-left.quaternion",
      [0, 1],
      [...turn(0, 0, 1, 0), ...turn(0, 0, 1, -1.2)],
    ),
    new QuaternionKeyframeTrack(
      "arm-right.quaternion",
      [0, 1],
      [...turn(0, 0, 1, 0), ...turn(1, 0, 1, 1.2)],
    ),
  ]);
}

export function hatFrame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 100,
    y: 90,
    pose: "stand",
    icon: null,
    iconLift: 0,
    look: 7,
    deskId: null,
    zone: null,
    monitor: null,
    bubble: "",
    status: "working",
    label: "",
    folder: "app",
    visible: true,
    roleIcon: "compass",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}
