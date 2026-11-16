/**
 * 가구 만들기 — three 수학·객체만(WebGL 없음). 가짜 모델은 Box 조각 1~2개인 Group.
 */

import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { worldOf } from "../render/view-fit.ts";
import type { FurnitureModel } from "./asset-manifest.ts";
import { buildFurniture } from "./furniture.ts";
import type { Prop } from "./office-props.ts";

function boxModel(
  material: MeshBasicMaterial,
  pieces: readonly (readonly [number, number, number])[],
): Group {
  const root = new Group();
  for (const [x, y, z] of pieces) {
    const mesh = new Mesh(new BoxGeometry(0.4, 0.2, 0.8), material);
    mesh.position.set(x, y, z);
    root.add(mesh);
  }
  return root;
}

function prop(model: FurnitureModel, x: number, y: number): Prop {
  return {
    model,
    at: { x, y },
    facing: "east",
    footprint: { width: 32, depth: 16 }, // 0.4×0.8 상자를 east로 돌린 크기
    elevation: 0,
    blocks: true,
  };
}

function meshesOf(group: Object3D): Mesh[] {
  const out: Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof Mesh) out.push(o as Mesh);
  });
  return out;
}

describe("buildFurniture", () => {
  it("두 번 이상 쓰는 모델은 조각마다 InstancedMesh 하나(count = 쓴 횟수)", () => {
    const wood = new MeshBasicMaterial({ color: "#d3a46d" });
    const models = new Map<FurnitureModel, Object3D>([
      [
        "desk",
        boxModel(wood, [
          [0, 0.1, 0],
          [0, 0.3, 0],
        ]),
      ],
    ]);
    const props = Array.from({ length: 24 }, (_, i) =>
      prop("desk", 20 + i * 16, 40),
    );
    const { group } = buildFurniture(models, props);
    const meshes = meshesOf(group);
    expect(meshes).toHaveLength(2);
    for (const mesh of meshes) {
      expect(mesh).toBeInstanceOf(InstancedMesh);
      if (!(mesh instanceof InstancedMesh)) continue;
      expect(mesh.count).toBe(24);
      expect(mesh.castShadow).toBe(true);
      expect(mesh.receiveShadow).toBe(true);
      expect(mesh.material).toBeInstanceOf(MeshStandardMaterial);
      const first = new Matrix4();
      mesh.getMatrixAt(0, first);
      const position = new Vector3().setFromMatrixPosition(first);
      const expected = worldOf(props[0]?.at ?? { x: 0, y: 0 });
      expect(position.x).toBeCloseTo(expected.x);
      expect(position.z).toBeCloseTo(expected.z);
    }
  });

  it("발자국 긴 쪽에 맞춘 균등 배율 — 바닥(y 0)에 놓는다", () => {
    const wood = new MeshBasicMaterial();
    const models = new Map<FurnitureModel, Object3D>([
      ["table", boxModel(wood, [[0, 0.1, 0]])],
    ]);
    // 모델 긴 쪽 0.8 → 발자국 긴 쪽 32px = 2월드 → 배율 2.5, east로 돌려 긴 쪽이 x.
    const { group } = buildFurniture(models, [prop("table", 100, 100)]);
    const mesh = meshesOf(group)[0];
    expect(mesh).toBeDefined();
    if (mesh === undefined) return;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    expect(box?.min.y).toBeCloseTo(0);
    expect(box?.max.y).toBeCloseTo(0.5);
    expect(box ? box.max.z - box.min.z : 0).toBeCloseTo(1);
    expect(box ? box.max.x - box.min.x : 0).toBeCloseTo(2);
  });

  it("한 번씩 쓰는 모델 3개(같은 재질) → 합친 Mesh 1개", () => {
    const wood = new MeshBasicMaterial({ color: "#d3a46d" });
    const models = new Map<FurnitureModel, Object3D>([
      ["table", boxModel(wood, [[0, 0.1, 0]])],
      ["side-table", boxModel(wood, [[0, 0.1, 0]])],
      ["bookcase-open", boxModel(wood, [[0, 0.1, 0]])],
    ]);
    const { group } = buildFurniture(models, [
      prop("table", 40, 40),
      prop("side-table", 80, 40),
      prop("bookcase-open", 120, 40),
    ]);
    const meshes = meshesOf(group);
    expect(meshes).toHaveLength(1);
    expect(meshes[0]).not.toBeInstanceOf(InstancedMesh);
    expect(meshes[0]?.castShadow).toBe(true);
  });

  it("Map에 없는 모델의 prop은 건너뛰고 던지지 않는다", () => {
    const models = new Map<FurnitureModel, Object3D>([
      ["desk", boxModel(new MeshBasicMaterial(), [[0, 0.1, 0]])],
    ]);
    const build = () =>
      buildFurniture(models, [
        prop("desk", 40, 40),
        prop("lounge-sofa", 80, 80),
      ]);
    expect(build).not.toThrow();
    expect(meshesOf(build().group)).toHaveLength(1);
  });

  it("dispose — 만든 geometry를 놓아준다", () => {
    const wood = new MeshBasicMaterial();
    const models = new Map<FurnitureModel, Object3D>([
      ["desk", boxModel(wood, [[0, 0.1, 0]])],
      ["table", boxModel(wood, [[0, 0.1, 0]])],
    ]);
    const furniture = buildFurniture(models, [
      prop("desk", 40, 40),
      prop("desk", 80, 40),
      prop("table", 120, 40),
    ]);
    const geometries: BufferGeometry[] = meshesOf(furniture.group).map(
      (mesh) => mesh.geometry,
    );
    const spies = geometries.map((geometry) => vi.spyOn(geometry, "dispose"));
    expect(spies).toHaveLength(2);
    furniture.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalled();
  });
});
