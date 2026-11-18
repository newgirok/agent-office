/**
 * 역할 모자(설계 §4) — 역할 → 모자 표, 모양마다 기하·재질 하나를 캐릭터끼리 같이 쓰기
 * (인스턴싱), 색은 무채색·재질 톤(팀 색·상태색과 겹치지 않음). WebGL 없음.
 */

import {
  type BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  type Material,
  type Object3D,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { roleOf } from "../render/role.ts";
import type { RoleIcon } from "../render/frame-kinds.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { createCharacterView } from "./character-view.ts";
import { HAT_COLORS, hatGeometry } from "./role-hat-shapes.ts";
import {
  createHatRack,
  HAT_KINDS,
  type HatKind,
  hatKindOf,
} from "./role-hats.ts";
import {
  hatFrame,
  isInstanced,
  isMesh,
  kenneyLikeModel,
} from "./role-hats-test-kit.ts";

const STATUS_COLORS = ["#ffd23f", "#c2413a", "#4e7447"];

function instanced(group: Object3D): InstancedMesh[] {
  const found: InstancedMesh[] = [];
  group.traverse((o) => {
    if (isInstanced(o)) found.push(o);
  });
  return found;
}

function wearing(role: RoleIcon, hats = createHatRack()) {
  const view = createCharacterView(
    { model: kenneyLikeModel(), recolor: {} },
    [],
    { reducedMotion: false, seed: 1, role, hats },
  );
  view.apply(hatFrame({ roleIcon: role }), 0);
  return { view, hats };
}

describe("hatKindOf — 역할 → 모자", () => {
  it("직함마다 모자, 팀장·표 밖 역할은 없음", () => {
    const table: Record<RoleIcon, HatKind | null> = {
      hammer: "headphones",
      shield: "guard-cap",
      compass: "explorer-hat",
      "set-square": "hard-hat",
      book: "beret",
      glasses: "magnifier",
      crown: null,
      ring: null,
    };
    for (const [role, kind] of Object.entries(table)) {
      expect(hatKindOf(role as RoleIcon)).toBe(kind);
    }
    expect(new Set(HAT_KINDS).size).toBe(6);
  });

  it("표 밖 역할(custom-worker)은 원래 이름 그대로, 모자 없음", () => {
    const role = roleOf({ agentId: "s1", agentType: "custom-worker" });
    expect(role.text).toBe("custom-worker");
    expect(hatKindOf(role.icon)).toBeNull();
    const { hats, view } = wearing(role.icon);
    hats.sync();
    expect(instanced(hats.group).filter((m) => m.count > 0)).toHaveLength(0);
    view.dispose();
  });
});

describe("createHatRack — 기하·재질 공유", () => {
  it("같은 모자끼리 InstancedMesh 하나 — 캐릭터가 늘어도 새 기하·재질을 만들지 않는다", () => {
    const hats = createHatRack();
    const first = wearing("hammer", hats);
    hats.sync();
    const geometries = (g: Object3D) =>
      new Set(instanced(g).map((m): BufferGeometry => m.geometry));
    const materials = (g: Object3D) =>
      new Set(instanced(g).map((m): Material => m.material as Material));
    const g1 = geometries(hats.group);
    const m1 = materials(hats.group);
    const more = Array.from({ length: 19 }, () => wearing("hammer", hats));
    hats.sync();
    const meshes = instanced(hats.group);
    expect(meshes).toHaveLength(1);
    expect(meshes[0]?.count).toBe(20);
    expect(meshes[0]?.name).toBe("hat-headphones");
    expect(geometries(hats.group)).toEqual(g1);
    expect(materials(hats.group)).toEqual(m1);
    // 캐릭터 쪽에는 모자 메시가 없다(머리 뼈엔 빈 기준점만).
    let hatMeshes = 0;
    first.view.object.traverse((o) => {
      if (isMesh(o) && g1.has(o.geometry)) hatMeshes += 1;
    });
    expect(hatMeshes).toBe(0);
    for (const { view } of [first, ...more]) view.dispose();
    hats.sync();
    expect(meshes[0]?.count ?? instanced(hats.group)[0]?.count).toBe(0);
    hats.dispose();
  });

  it("모양이 다른 모자는 재질 하나를 같이 쓰고, 모양 수만큼만 메시를 둔다", () => {
    const hats = createHatRack();
    const roles: RoleIcon[] = ["hammer", "shield", "compass", "set-square"];
    const views = [...roles, "book", "glasses", "hammer"].map(
      (r) => wearing(r as RoleIcon, hats).view,
    );
    hats.sync();
    const meshes = instanced(hats.group);
    expect(meshes).toHaveLength(6);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
    for (const view of views) view.dispose();
    hats.dispose();
  });

  it("뼈가 없는 모델(캡슐)은 모자 없이 던지지 않는다", () => {
    const hats = createHatRack();
    const view = createCharacterView(null, [], {
      reducedMotion: false,
      seed: 3,
      role: "hammer",
      hats,
    });
    expect(() => view.apply(hatFrame(), 0.1)).not.toThrow();
    hats.sync();
    expect(instanced(hats.group).filter((m) => m.count > 0)).toHaveLength(0);
    view.dispose();
  });
});

/** sRGB hex → CIELAB(D65). */
function lab(hex: string): [number, number, number] {
  const c = new Color(hex); // 작업 공간(선형) 값
  const x = (0.4124 * c.r + 0.3576 * c.g + 0.1805 * c.b) / 0.95047;
  const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const z = (0.0193 * c.r + 0.1192 * c.g + 0.9505 * c.b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

describe("HAT_COLORS — 무채색·재질 톤", () => {
  const all = HAT_KINDS.flatMap((kind) => HAT_COLORS[kind]);
  const reserved = [
    ...STATUS_COLORS,
    ...TEAM_COLORS.flatMap((t) => [t.accent, t.rug]),
  ];

  it("채도가 낮고(C* ≤ 30), 팀 색·상태색과 ΔE 12 이상 떨어진다", () => {
    for (const hex of all) {
      const [, a, b] = lab(hex);
      expect(Math.hypot(a, b), hex).toBeLessThanOrEqual(30);
      for (const other of reserved) {
        expect(deltaE(hex, other), `${hex} vs ${other}`).toBeGreaterThanOrEqual(
          12,
        );
      }
    }
  });

  it("모자 기하의 정점 색은 그 모자의 HAT_COLORS 값뿐이다", () => {
    for (const kind of HAT_KINDS) {
      const geometry = hatGeometry(kind);
      const colors = geometry.getAttribute("color");
      const allowed = HAT_COLORS[kind].map((hex) => new Color(hex));
      expect(colors.count).toBe(geometry.getAttribute("position").count);
      for (let i = 0; i < colors.count; i += 1) {
        const c = new Color(colors.getX(i), colors.getY(i), colors.getZ(i));
        const near = (a: Color) =>
          Math.max(
            Math.abs(a.r - c.r),
            Math.abs(a.g - c.g),
            Math.abs(a.b - c.b),
          ) < 1e-6;
        expect(allowed.some(near), kind).toBe(true);
      }
      geometry.dispose();
    }
  });
});

describe("createHatRack — 놓기", () => {
  it("dispose는 공유 기하·재질을 놓고 묶음을 비운다", () => {
    const hats = createHatRack();
    const { view } = wearing("book", hats);
    hats.sync();
    const scene = new Group();
    scene.add(hats.group);
    const [mesh] = instanced(hats.group);
    if (mesh === undefined) throw new Error("모자 메시 없음");
    const spies = [
      vi.spyOn(mesh.geometry, "dispose"),
      vi.spyOn(mesh.material as Material, "dispose"),
      vi.spyOn(mesh, "dispose"),
    ];
    view.dispose();
    hats.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    expect(instanced(hats.group)).toHaveLength(0);
  });
});
