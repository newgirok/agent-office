/**
 * 역할 모자(8단계 설계 §4) — 역할(`role.ts`의 `RoleIcon`)마다 모자 모양 하나, 팀장·표 밖
 * 역할은 없음. 캐릭터의 머리 뼈(돋보기는 오른팔 뼈)에는 **빈 기준점**(`Object3D`)만 붙여
 * 걷기·앉기·퇴장 애니메이션을 그대로 따라가게 하고, 그림은 모자 모양마다 `InstancedMesh`
 * 하나가 그린다 — 그리기 전 `sync`가 기준점들의 월드 행렬을 인스턴스 행렬로 옮긴다. 그래서
 * 그리기 호출은 사람 수와 무관하게 모양 수(최대 6)이고, 모양·재질은 묶음 하나가 한 번만
 * 만든다(캐릭터가 늘어도 새 geometry·재질 없음). 캐릭터를 놓으면(`wear`가 돌려준 함수)
 * 기준점이 뼈에서 떨어지고 인스턴스에서도 빠진다.
 */

import {
  Box3,
  type BufferGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three";
import type { RoleIcon } from "../render/frame-kinds.ts";
import { HAT_BONE, type HatKind, hatGeometry } from "./role-hat-shapes.ts";

export type { HatKind } from "./role-hat-shapes.ts";

export const HAT_KINDS: readonly HatKind[] = [
  "headphones",
  "guard-cap",
  "explorer-hat",
  "hard-hat",
  "beret",
  "magnifier",
];

/** 역할 → 모자. 리뷰어는 손 돋보기(실루엣 비교로 고름 — 안경은 머리 실루엣 안에 묻힌다). */
const HAT_OF: Readonly<Record<RoleIcon, HatKind | null>> = {
  hammer: "headphones",
  shield: "guard-cap",
  compass: "explorer-hat",
  "set-square": "hard-hat",
  book: "beret",
  glasses: "magnifier",
  crown: null, // 팀장 — 왕관 아이콘·직함·팀장 의자로
  ring: null, // 표 밖 역할·서브 — 원래 이름만
};

export function hatKindOf(role: RoleIcon): HatKind | null {
  return Object.hasOwn(HAT_OF, role) ? HAT_OF[role] : null;
}

export interface HatRack {
  readonly group: Group;
  /** 맞춘 모델(부모 없음)에 모자 기준점을 붙인다 — 놓는 함수, 뼈가 없으면 null. */
  wear(root: Object3D, kind: HatKind): (() => void) | null;
  /** 그리기 전에 — 기준점 월드 행렬 → 인스턴스 행렬. */
  sync(): void;
  dispose(): void;
}

/** 모델에서 모자 기준점 자리 — 머리 상자 윗면 가운데(돋보기는 몸 상자 −x 끝 = 오른손 끝),
 * 배율 = 머리 폭. 모델 바인드 포즈(부모 없음 → 월드 = 모델 좌표)에서 재고 뼈에 붙인다. */
function anchorOn(root: Object3D, kind: HatKind): Object3D | null {
  root.updateMatrixWorld(true);
  const bone = root.getObjectByName(HAT_BONE[kind]);
  const headMesh = root.getObjectByName("head-mesh");
  if (bone === undefined || headMesh === undefined) return null;
  const head = new Box3().setFromObject(headMesh);
  const width = head.max.x - head.min.x;
  if (!(width > 0)) return null;
  const anchor = new Object3D();
  anchor.name = `hat-${kind}`;
  if (kind === "magnifier") {
    const bodyMesh = root.getObjectByName("body-mesh");
    if (bodyMesh === undefined) return null;
    const hand = new Box3().setFromObject(bodyMesh).min.x;
    const arm = bone.getWorldPosition(new Vector3());
    anchor.position.set(hand, arm.y, arm.z);
  } else {
    const center = head.getCenter(new Vector3());
    anchor.position.set(center.x, head.max.y, center.z);
  }
  anchor.scale.setScalar(width);
  anchor.updateMatrixWorld(true);
  bone.attach(anchor);
  return anchor;
}

const FIRST_CAPACITY = 8;

interface Slot {
  mesh: InstancedMesh;
  readonly anchors: Object3D[];
}

export function createHatRack(): HatRack {
  const group = new Group();
  group.name = "role-hats";
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
  });
  const geometries = new Map<HatKind, BufferGeometry>();
  const slots = new Map<HatKind, Slot>();

  function instanced(kind: HatKind, capacity: number): InstancedMesh {
    let geometry = geometries.get(kind);
    if (geometry === undefined) {
      geometry = hatGeometry(kind);
      geometries.set(kind, geometry);
    }
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.name = `hat-${kind}`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false; // 경계 구는 처음 행렬로 굳는다 — 움직이는 사람이라 끈다
    group.add(mesh);
    return mesh;
  }

  /** 자리가 모자라면 두 배 용량으로 바꾼다(모양·재질은 그대로). */
  function slotFor(kind: HatKind): Slot {
    let slot = slots.get(kind);
    if (slot === undefined) {
      slot = { mesh: instanced(kind, FIRST_CAPACITY), anchors: [] };
      slots.set(kind, slot);
    }
    const capacity = slot.mesh.instanceMatrix.count;
    if (slot.anchors.length >= capacity) {
      group.remove(slot.mesh);
      slot.mesh.dispose();
      slot.mesh = instanced(kind, capacity * 2);
    }
    return slot;
  }

  return {
    group,
    wear(root, kind) {
      const anchor = anchorOn(root, kind);
      if (anchor === null) return null;
      const slot = slotFor(kind);
      slot.anchors.push(anchor);
      return () => {
        const i = slot.anchors.indexOf(anchor);
        if (i !== -1) slot.anchors.splice(i, 1);
        anchor.removeFromParent();
      };
    },
    sync() {
      for (const { mesh, anchors } of slots.values()) {
        anchors.forEach((anchor, i) => {
          anchor.updateWorldMatrix(true, false);
          mesh.setMatrixAt(i, anchor.matrixWorld);
        });
        mesh.count = anchors.length;
        mesh.visible = anchors.length > 0;
        if (anchors.length > 0) mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const { mesh } of slots.values()) {
        group.remove(mesh);
        mesh.dispose();
      }
      slots.clear();
      for (const geometry of geometries.values()) geometry.dispose();
      geometries.clear();
      material.dispose();
    },
  };
}
