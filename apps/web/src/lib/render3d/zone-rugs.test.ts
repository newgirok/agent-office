/**
 * 구역 깔개 — three 객체만(WebGL 없음).
 */

import { BoxGeometry, Mesh, MeshStandardMaterial } from "three";
import { describe, expect, it, vi } from "vitest";
import {
  DESKS,
  TILE,
  ZONE_COUNT,
  ZONE_ORIGINS,
} from "../render/office-layout.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";
import { deskSet, SIGN_FOOTPRINTS } from "./office-props.ts";
import { buildZoneRugs } from "./zone-rugs.ts";

describe("buildZoneRugs", () => {
  it("구역마다 이름 zone-rug-<z>인 Mesh 하나, 가운데·색·그림자가 맞다", () => {
    const rugs = buildZoneRugs();
    const meshes = rugs.group.children.filter(
      (c): c is Mesh => c instanceof Mesh,
    );
    expect(meshes).toHaveLength(ZONE_COUNT);
    ZONE_ORIGINS.forEach((origin, zone) => {
      const mesh = meshes.find((m) => m.name === `zone-rug-${zone}`);
      expect(mesh, `zone-rug-${zone}`).toBeDefined();
      if (mesh === undefined) return;
      const center = worldOf({ x: origin.x + 55.5, y: origin.y + 31 });
      expect(mesh.position.x).toBeCloseTo(center.x);
      expect(mesh.position.z).toBeCloseTo(center.z);
      // 구역 팻말도 깔개(책상 묶음)와 같은 가운데 x.
      const sign = SIGN_FOOTPRINTS[zone];
      expect(sign && worldOf(sign.at).x, `zone-sign-${zone}`).toBeCloseTo(
        mesh.position.x,
      );
      expect(mesh.material).toBeInstanceOf(MeshStandardMaterial);
      if (!(mesh.material instanceof MeshStandardMaterial)) return;
      expect(`#${mesh.material.color.getHexString()}`).toBe(
        TEAM_COLORS[zone]?.rug,
      );
      expect(mesh.receiveShadow).toBe(true);
      expect(mesh.castShadow).toBe(false);
    });
    rugs.dispose();
  });

  it("깔개가 구역 책상 묶음(책상 발자국) 세로를 덮고 세로 통로(x 64·210·350)는 안 덮는다", () => {
    const rugs = buildZoneRugs();
    const meshes = rugs.group.children.filter(
      (c): c is Mesh => c instanceof Mesh,
    );
    for (const mesh of meshes) {
      const zone = Number(mesh.name.replace("zone-rug-", ""));
      if (!(mesh.geometry instanceof BoxGeometry)) throw new Error("상자 아님");
      const { width, depth } = mesh.geometry.parameters;
      const [x0, x1] = [
        mesh.position.x - width / 2,
        mesh.position.x + width / 2,
      ];
      const [z0, z1] = [
        mesh.position.z - depth / 2,
        mesh.position.z + depth / 2,
      ];
      const desks = DESKS.filter((d) => d.zone === zone)
        .flatMap((d) => deskSet(d))
        .filter((p) => p.model === "door-desk");
      expect(desks.length, `zone ${zone}`).toBe(7);
      for (const p of desks) {
        expect(z0 * TILE, `zone ${zone}`).toBeLessThanOrEqual(
          p.at.y - p.footprint.depth / 2,
        );
        expect(z1 * TILE, `zone ${zone}`).toBeGreaterThanOrEqual(
          p.at.y + p.footprint.depth / 2,
        );
      }
      for (const aisle of [64, 210, 350]) {
        expect(
          aisle / TILE < x0 || x1 < aisle / TILE,
          `zone ${zone} ${aisle}`,
        ).toBe(true);
      }
    }
    rugs.dispose();
  });

  it("dispose — geometry·material을 놓는다", () => {
    const rugs = buildZoneRugs();
    const meshes = rugs.group.children.filter(
      (c): c is Mesh => c instanceof Mesh,
    );
    const geometrySpy = vi.spyOn(BoxGeometry.prototype, "dispose");
    const materialSpy = vi.spyOn(MeshStandardMaterial.prototype, "dispose");
    rugs.dispose();
    expect(geometrySpy).toHaveBeenCalled();
    expect(materialSpy).toHaveBeenCalledTimes(meshes.length);
    geometrySpy.mockRestore();
    materialSpy.mockRestore();
  });
});
