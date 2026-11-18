/**
 * 캐릭터 모자(Review Focus 4) — 모자 기준점이 머리 뼈(리뷰어 돋보기는 오른팔 뼈)의 자식이라
 * 걷기·앉기·퇴장 클립 내내 뼈와의 상대 자리가 일정하고, 캐릭터를 놓으면 모자도 떨어진다.
 */

import {
  Group,
  type InstancedMesh,
  Matrix4,
  type Object3D,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import type { Pose, RoleIcon } from "../render/frame-kinds.ts";
import { createCharacterView } from "./character-view.ts";
import { createHatRack } from "./role-hats.ts";
import {
  hatFrame,
  isInstanced,
  kenneyLikeModel,
  movingClip,
} from "./role-hats-test-kit.ts";

const CLIPS = ["walk", "drive", "sit", "idle"].map(movingClip);

/** 걷기 → 앉아 타이핑 → 퇴장(문으로 걸음) 순서, 0.13초씩. */
const STEPS: readonly (readonly [Pose, boolean])[] = [
  ...Array.from({ length: 6 }, () => ["walk-left", false] as const),
  ...Array.from({ length: 6 }, () => ["sit-type", false] as const),
  ...Array.from({ length: 6 }, () => ["walk-down", true] as const),
];

function only(group: Object3D): InstancedMesh {
  const found: InstancedMesh[] = [];
  group.traverse((o) => {
    if (isInstanced(o) && o.count > 0) found.push(o);
  });
  expect(found).toHaveLength(1);
  const [mesh] = found;
  if (mesh === undefined) throw new Error("모자 없음");
  return mesh;
}

describe.each<[RoleIcon, string]>([
  ["compass", "head"],
  ["hammer", "head"],
  ["glasses", "arm-right"],
])("%s 모자는 %s 뼈를 따라간다", (role, boneName) => {
  it("클립 내내 뼈 → 모자 상대 행렬·거리가 일정하다", () => {
    const hats = createHatRack();
    const scene = new Group();
    const view = createCharacterView(
      { model: kenneyLikeModel(), recolor: {} },
      CLIPS,
      { reducedMotion: false, seed: 2, role, hats },
    );
    scene.add(hats.group, view.object);
    const bone = view.object.getObjectByName(boneName);
    if (bone === undefined) throw new Error(`${boneName} 없음`);
    const distances: number[] = [];
    const boneSpots: Vector3[] = [];
    let first: Matrix4 | null = null;
    for (const [pose, leaving] of STEPS) {
      view.apply(hatFrame({ pose, leaving, roleIcon: role }), 0.13);
      hats.sync();
      const hat = new Matrix4();
      only(hats.group).getMatrixAt(0, hat);
      const boneAt = new Vector3().setFromMatrixPosition(bone.matrixWorld);
      boneSpots.push(boneAt);
      distances.push(
        new Vector3().setFromMatrixPosition(hat).distanceTo(boneAt),
      );
      const local = bone.matrixWorld.clone().invert().multiply(hat);
      first ??= local;
      local.elements.forEach((v, i) =>
        expect(v).toBeCloseTo(first?.elements[i] ?? Number.NaN, 5),
      );
    }
    // 뼈가 실제로 움직였다(그래야 따라가기 검사가 뜻이 있다).
    const spread = Math.max(
      ...boneSpots.map((p) => p.distanceTo(boneSpots[0] ?? p)),
    );
    expect(spread).toBeGreaterThan(0.1);
    for (const d of distances) expect(d).toBeCloseTo(distances[0] ?? 0, 5);
    expect(bone.children.length).toBe(1); // 기준점 하나만(메시 없음)
    view.dispose();
    expect(bone.children.length).toBe(0); // 놓으면 떨어진다
    hats.sync();
    expect(
      [...hats.group.children].every((m) => !isInstanced(m) || m.count === 0),
    ).toBe(true);
    hats.dispose();
  });
});

describe("모자 자리", () => {
  it("모자 기준점은 머리 상자 윗면 가운데, 크기는 머리 폭", () => {
    const hats = createHatRack();
    const model = kenneyLikeModel();
    const view = createCharacterView({ model, recolor: {} }, [], {
      reducedMotion: false,
      seed: 2,
      role: "set-square",
      hats,
    });
    view.apply(hatFrame({ roleIcon: "set-square" }), 0);
    hats.sync();
    const hat = new Matrix4();
    only(hats.group).getMatrixAt(0, hat);
    const at = new Vector3().setFromMatrixPosition(hat);
    const scale = new Vector3().setFromMatrixScale(hat);
    const fit = 1.5 / 0.671; // CHARACTER_HEIGHT / 모델 키
    expect(at.y).toBeCloseTo(0.671 * fit, 3);
    expect(scale.x).toBeCloseTo(0.454 * fit, 3);
    expect(scale.y).toBeCloseTo(scale.x, 5);
    view.dispose();
    hats.dispose();
  });
});
