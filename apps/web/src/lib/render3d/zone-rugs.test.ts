/**
 * 구역 깔개 — three 객체만(WebGL 없음).
 */

import { BoxGeometry, Mesh, MeshStandardMaterial } from "three";
import { describe, expect, it, vi } from "vitest";
import { ZONE_COUNT, ZONE_ORIGINS } from "../render/office-layout.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";
import { SIGN_FOOTPRINTS } from "./office-props.ts";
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
      const center = worldOf({ x: origin.x + 63.5, y: origin.y + 33 });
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
