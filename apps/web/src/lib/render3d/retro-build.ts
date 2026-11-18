/**
 * 90년대 가구 만들기(8단계 설계 §3) — 코드 도형 조각 목록(`retro-desks.ts`·`retro-props.ts`)을
 * 도형마다 같은 색 조각끼리 합친 geometry 하나 + `InstancedMesh` 하나로 놓는다(5단계 가구
 * 규칙). 그래서 그리기 호출 = 도형·색 수이고 책상·칸막이 수와 무관하다. 칸막이 윗단 띠는
 * 흰 재질 + 인스턴스 색(그 구역 팀 색). 에셋을 기다리지 않는다(파일이 없다).
 */

import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Point, TILE } from "../render/office-layout.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";
import type { PartitionSegment } from "./partition-layout.ts";
import {
  type Facing,
  facingYaw,
  type Prop,
  RETRO_TEMPLATES,
  type RetroModel,
} from "./prop-place.ts";
import type { BoxPart, Template } from "./retro-desks.ts";
import { PARTITION, TEAM_TINT } from "./retro-props.ts";

const Y_AXIS = new Vector3(0, 1, 0);

/** 도형 하나를 `at`(논리 px)·`elevation`에 `facing`으로 — `lengthX`는 로컬 x 배율. */
export function placementMatrix(
  at: Point,
  facing: Facing,
  elevation = 0,
  lengthX = 1,
): Matrix4 {
  const p = worldOf(at, elevation);
  return new Matrix4().compose(
    new Vector3(p.x, p.y, p.z),
    new Quaternion().setFromAxisAngle(Y_AXIS, facingYaw(facing)),
    new Vector3(lengthX, 1, 1),
  );
}

function geometryOf(part: BoxPart): BufferGeometry {
  const [x, y, z] = part.size;
  const geometry =
    part.shape === "cylinder"
      ? new CylinderGeometry(x / 2, z / 2, y, 16)
      : new BoxGeometry(x, y, z);
  geometry.translate(...part.at);
  return geometry;
}

interface Placement {
  readonly matrix: Matrix4;
  readonly tint?: string;
}

/** 색 → 조각들(조각 순서 그대로). */
function byColor(parts: readonly BoxPart[]): Map<string, BoxPart[]> {
  const groups = new Map<string, BoxPart[]>();
  for (const part of parts) {
    groups.set(part.color, [...(groups.get(part.color) ?? []), part]);
  }
  return groups;
}

export function buildRetroFurniture(
  props: readonly Prop[],
  partitions: readonly PartitionSegment[],
): { readonly group: Group; dispose(): void } {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const meshes: InstancedMesh[] = [];
  const materials = new Map<string, MeshStandardMaterial>();
  const materialOf = (color: string): MeshStandardMaterial => {
    const key = color === TEAM_TINT ? "#ffffff" : color;
    const found = materials.get(key);
    if (found !== undefined) return found;
    const made = new MeshStandardMaterial({ color: key, roughness: 0.85 });
    materials.set(key, made);
    return made;
  };

  const add = (template: Template, placements: readonly Placement[]) => {
    if (placements.length === 0) return;
    for (const [color, parts] of byColor(template.parts)) {
      const pieces = parts.map(geometryOf);
      const merged = pieces.length > 1 ? mergeGeometries(pieces) : pieces[0];
      if (pieces.length > 1) for (const piece of pieces) piece.dispose();
      if (merged === undefined || merged === null) continue;
      geometries.push(merged);
      const mesh = new InstancedMesh(
        merged,
        materialOf(color),
        placements.length,
      );
      mesh.name = `${template.name}/${[...new Set(parts.map((p) => p.name))].join("+")}`;
      const tint = new Color();
      placements.forEach((placement, i) => {
        mesh.setMatrixAt(i, placement.matrix);
        if (color === TEAM_TINT)
          mesh.setColorAt(i, tint.set(placement.tint ?? "#ffffff"));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
      group.add(mesh);
    }
  };

  const models = Object.keys(RETRO_TEMPLATES) as RetroModel[];
  for (const model of models) {
    if (model === "partition") continue; // 팀 색이 필요해 구역이 있는 칸막이 자리로 놓는다.
    add(
      RETRO_TEMPLATES[model],
      props
        .filter((prop) => prop.model === model)
        .map((prop) => ({
          matrix: placementMatrix(prop.at, prop.facing, prop.elevation),
        })),
    );
  }
  add(
    PARTITION,
    partitions.map((segment) => ({
      matrix: placementMatrix(
        segment.at,
        segment.facing,
        0,
        segment.length / TILE,
      ),
      tint: TEAM_COLORS[segment.zone]?.accent ?? "#ffffff",
    })),
  );

  return {
    group,
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials.values()) material.dispose();
      group.clear();
    },
  };
}
