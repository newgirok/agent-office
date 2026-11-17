/**
 * 캐릭터 한 명 — three 객체만(WebGL 없음). 모델이 없으면 캡슐, 클립이 없거나 일부만
 * 있어도 던지지 않는다(Review Focus 1·5). 가짜 모델은 이름 붙은 뼈 대신 Object3D 둘.
 */

import {
  AnimationClip,
  Bone,
  Box3,
  BoxGeometry,
  Float32BufferAttribute,
  type BufferGeometry,
  CapsuleGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  Object3D,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";
import type { CharacterFrame } from "../render/director.ts";
import { POSES, type Pose } from "../render/frame-kinds.ts";
import { worldOf } from "../render/view-fit.ts";
import { CHARACTER_HEIGHT, DESK_SEAT_HEIGHT } from "../render/world-heights.ts";
import { createCharacterView } from "./character-view.ts";
import { POSE_CLIPS } from "./clip-table.ts";

function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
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

function isMesh(o: Object3D): o is Mesh<BufferGeometry, Material> {
  return o instanceof Mesh;
}

/** 키 2짜리 모델 — `root` 아래 `torso`와 상자 하나. */
function fakeModel(): Object3D {
  const model = new Group();
  const root = new Object3D();
  root.name = "root";
  const torso = new Object3D();
  torso.name = "torso";
  const box = new Mesh(
    new BoxGeometry(1, 2, 1).translate(0, 1, 0),
    new MeshStandardMaterial({ name: "colormap" }),
  );
  root.add(torso, box);
  model.add(root);
  return model;
}

/** `torso.position` x를 `from`(0초) → `to`(`seconds`초)로. */
function torsoClip(name: string, from: number, to: number, seconds = 1) {
  const values = [from, 0, 0, to, 0, 0];
  const track = new NumberKeyframeTrack("torso.position", [0, seconds], values);
  return new AnimationClip(name, seconds, [track]);
}

const SIT = new AnimationClip("sit", 0.2, [
  new NumberKeyframeTrack(
    "root.position",
    [0, 0.2],
    [0, -0.15, 0, 0, -0.15, 0],
  ),
  new NumberKeyframeTrack("torso.position", [0, 0.2], [9, 0, 0, 9, 0, 0]),
]);

function node(view: { object: Object3D }, name: string): Object3D {
  const found = view.object.getObjectByName(name);
  if (found === undefined) throw new Error(`${name} 없음`);
  return found;
}

const source = () => ({ model: fakeModel(), recolor: {} });
const options = { reducedMotion: false, seed: 7 };

describe("createCharacterView — 대체·던지지 않기", () => {
  it("모델이 없으면 캡슐로 그리고, 어떤 자세에도 던지지 않으며 x·z는 worldOf", () => {
    const view = createCharacterView(null, [], options);
    const geometries: BufferGeometry[] = [];
    view.object.traverse((o) => {
      if (isMesh(o)) geometries.push(o.geometry);
    });
    expect(geometries.some((g) => g instanceof CapsuleGeometry)).toBe(true);
    for (const pose of [...POSES, "dance" as Pose]) {
      expect(() => view.apply(frame({ pose }), 0.1)).not.toThrow();
    }
    const at = worldOf({ x: 100, y: 90 });
    expect(view.object.position.x).toBeCloseTo(at.x);
    expect(view.object.position.z).toBeCloseTo(at.z);
    view.dispose();
  });

  it("클립이 하나도 없는 모델도 던지지 않고, 키를 CHARACTER_HEIGHT로 맞춘다", () => {
    const view = createCharacterView(source(), [], options);
    for (const pose of [...POSES, "dance" as Pose]) {
      expect(() => view.apply(frame({ pose }), 0.1)).not.toThrow();
    }
    view.apply(frame({ pose: "stand" }), 1);
    const size = new Box3().setFromObject(view.object).getSize(new Vector3());
    expect(size.y).toBeCloseTo(CHARACTER_HEIGHT, 1);
    view.dispose();
  });

  it("앉은 자세는 몸이 의자 높이로 초당 6 보간해 올라간다", () => {
    const view = createCharacterView(source(), [], options);
    view.apply(frame({ pose: "stand" }), 0);
    expect(view.object.position.y).toBe(0);
    view.apply(frame({ pose: "sit-type" }), 0.05);
    expect(view.object.position.y).toBeCloseTo(DESK_SEAT_HEIGHT * 0.3);
    for (let i = 0; i < 3; i += 1) view.apply(frame({ pose: "sit-type" }), 1);
    expect(view.object.position.y).toBeCloseTo(DESK_SEAT_HEIGHT);
    view.dispose();
  });
});

/** 뼈 하나에 묶인 SkinnedMesh 모델 — Kenney 캐릭터처럼 골격을 가진다. */
function skinnedModel(): { model: Object3D; skeleton: Skeleton } {
  const geometry = new BoxGeometry(1, 2, 1).translate(0, 1, 0);
  const count = geometry.getAttribute("position").count;
  geometry.setAttribute(
    "skinIndex",
    new Uint16BufferAttribute(new Uint16Array(count * 4), 4),
  );
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) weights[i * 4] = 1;
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  const bone = new Bone();
  bone.name = "root";
  const mesh = new SkinnedMesh(geometry, new MeshStandardMaterial());
  const skeleton = new Skeleton([bone]);
  const model = new Group();
  model.add(bone, mesh);
  mesh.bind(skeleton);
  return { model, skeleton };
}

describe("createCharacterView — 골격 놓기", () => {
  it("dispose는 복제한 골격만 놓고 원본 골격은 건드리지 않는다", () => {
    const { model, skeleton } = skinnedModel();
    const original = vi.spyOn(skeleton, "dispose");
    const view = createCharacterView({ model, recolor: {} }, [], options);
    view.apply(frame({ pose: "sit-type" }), 0.1);
    const copies: Skeleton[] = [];
    view.object.traverse((o) => {
      if (o instanceof SkinnedMesh) copies.push(o.skeleton);
    });
    expect(copies).toHaveLength(1);
    expect(copies[0]).not.toBe(skeleton);
    const cloned = copies.map((copy) => vi.spyOn(copy, "dispose"));
    view.dispose();
    for (const spy of cloned) expect(spy).toHaveBeenCalledTimes(1);
    expect(original).not.toHaveBeenCalled();
  });
});

describe("createCharacterView — 클립", () => {
  it("자세가 바뀌면 0.25초에 걸쳐 섞어 바꾼다", () => {
    const clips = [torsoClip("idle", 1, 1), torsoClip("walk", 5, 5)];
    const view = createCharacterView(source(), clips, options);
    view.apply(frame({ pose: "walk-left" }), 0.1);
    expect(node(view, "torso").position.x).toBeCloseTo(5);
    view.apply(frame({ pose: "stand" }), 0.1);
    const mid = node(view, "torso").position.x;
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(5);
    view.apply(frame({ pose: "stand" }), 0.5);
    expect(node(view, "torso").position.x).toBeCloseTo(1);
    view.dispose();
  });

  it("앉은 자세는 하체(root·다리)를 앉은 대기 클립에서 가져온다", () => {
    const clips = [torsoClip("idle", 1, 1), SIT];
    const view = createCharacterView(source(), clips, options);
    view.apply(frame({ pose: "sit-think" }), 0.1);
    expect(POSE_CLIPS["sit-think"][0]?.clip).toBe("idle");
    expect(node(view, "root").position.y).toBeCloseTo(-0.15);
    expect(node(view, "torso").position.x).toBeCloseTo(1);
    view.dispose();
  });

  it("멈춘 자세(hold) 클립은 시간이 흘러도 그 시각에 머문다", () => {
    const choice = POSE_CLIPS["sit-raise-hand"][0];
    const hold = choice?.hold ?? 0;
    expect(hold).toBeGreaterThan(0);
    const raise = torsoClip(choice?.clip ?? "", 0, 1, 0.4);
    const view = createCharacterView(source(), [raise, SIT], options);
    for (let i = 0; i < 5; i += 1) {
      view.apply(frame({ pose: "sit-raise-hand" }), 0.13);
    }
    expect(node(view, "torso").position.x).toBeCloseTo(hold / 0.4);
    view.dispose();
  });

  it("움직임 줄이기면 클립 시간이 흐르지 않고 자세는 바로 바뀐다", () => {
    const clips = [torsoClip("idle", 0, 1), torsoClip("walk", 5, 6)];
    const view = createCharacterView(source(), clips, {
      reducedMotion: true,
      seed: 1,
    });
    for (let i = 0; i < 4; i += 1) view.apply(frame({ pose: "stand" }), 0.2);
    expect(node(view, "torso").position.x).toBeCloseTo(0);
    view.apply(frame({ pose: "walk-up" }), 0.2);
    expect(node(view, "torso").position.x).toBeCloseTo(5);
    view.dispose();
  });
});
