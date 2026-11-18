/**
 * 90년대 가구 만들기(`retro-build.ts`) — three 객체만(WebGL 없음). 같은 도형은 InstancedMesh
 * 하나로 묶여 그리기 호출이 책상·칸막이 수만큼 늘지 않는다(설계 §3 끝).
 */

import {
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { DESKS, TILE } from "../render/office-layout.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";
import { PROPS } from "./office-props.ts";
import { PARTITION_SEGMENTS } from "./partition-layout.ts";
import { buildRetroFurniture } from "./retro-build.ts";

function meshesOf(group: Object3D): Mesh[] {
  const out: Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof Mesh) out.push(o as Mesh);
  });
  return out;
}

function instanced(group: Object3D, name: string): InstancedMesh {
  const found = group.getObjectByName(name);
  if (!(found instanceof InstancedMesh)) throw new Error(`${name} 없음`);
  return found as InstancedMesh;
}

describe("buildRetroFurniture", () => {
  it("문짝 상판은 InstancedMesh 하나 — 책상 24 + 리드 곁책상 4", () => {
    const built = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
    const { group } = built;
    const tops = instanced(group, "door-desk/top");
    expect(tops.count).toBe(28);
    expect(instanced(group, "door-desk/leg+hinge-band").count).toBe(28);
    expect(instanced(group, "computer/crt-bezel+crt-body+tower").count).toBe(
      DESKS.length,
    );
    expect(
      instanced(group, "lead-chair/seat+back+headrest+arm-pad").count,
    ).toBe(DESKS.filter((d) => d.head).length);
    // 첫 상판 인스턴스가 첫 문짝 책상 자리에 있다.
    const first = PROPS.find((p) => p.model === "door-desk");
    const m = new Matrix4();
    tops.getMatrixAt(0, m);
    const at = new Vector3().setFromMatrixPosition(m);
    const expected = worldOf(first?.at ?? { x: 0, y: 0 });
    expect(at.x).toBeCloseTo(expected.x);
    expect(at.z).toBeCloseTo(expected.z);
    built.dispose();
  });

  it("모든 조각이 InstancedMesh, 그리기 호출 수는 책상·칸막이 수와 무관", () => {
    const all = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
    // 책상 세트 도형은 모델마다 하나씩만 남긴다.
    const seen = new Set<string>();
    const few = buildRetroFurniture(
      PROPS.filter((p) => {
        if (!["door-desk", "computer", "lead-chair"].includes(p.model)) {
          return true;
        }
        const first = !seen.has(p.model);
        seen.add(p.model);
        return first;
      }),
      PARTITION_SEGMENTS.slice(0, 3),
    );
    const meshes = meshesOf(all.group);
    expect(meshes.length).toBeLessThanOrEqual(32);
    for (const mesh of meshes) {
      expect(mesh, mesh.name).toBeInstanceOf(InstancedMesh);
      expect(mesh.castShadow).toBe(true);
      expect(mesh.receiveShadow).toBe(true);
    }
    expect(meshesOf(few.group)).toHaveLength(meshes.length);
    all.dispose();
    few.dispose();
  });

  it("칸막이 윗단 띠 색 = 그 구역 TEAM_COLORS[zone].accent, 몸은 패브릭 색 하나", () => {
    const built = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
    const { group } = built;
    const trim = instanced(group, "partition/partition-trim");
    expect(trim.count).toBe(PARTITION_SEGMENTS.length);
    const color = new Color();
    PARTITION_SEGMENTS.forEach((segment, i) => {
      trim.getColorAt(i, color);
      const accent = TEAM_COLORS[segment.zone]?.accent ?? "";
      expect(color.getHex(), `segment ${i}`).toBe(new Color(accent).getHex());
    });
    const panel = instanced(group, "partition/partition-panel");
    expect(panel.instanceColor).toBeNull();
    // 칸막이 길이 = 발자국 긴 쪽(인스턴스 배율).
    const m = new Matrix4();
    const scale = new Vector3();
    PARTITION_SEGMENTS.forEach((segment, i) => {
      panel.getMatrixAt(i, m);
      m.decompose(new Vector3(), new Quaternion(), scale);
      expect(scale.x * TILE).toBeCloseTo(segment.length);
    });
    built.dispose();
  });

  it("dispose — 만든 geometry·재질을 놓아준다", () => {
    const built = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
    const meshes = meshesOf(built.group);
    const spies = meshes.map((mesh) => vi.spyOn(mesh.geometry, "dispose"));
    built.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalled();
    expect(built.group.children).toHaveLength(0);
  });
});
