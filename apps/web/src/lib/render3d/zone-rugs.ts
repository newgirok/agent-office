/**
 * 구역 깔개 — 코드 도형(새 에셋 아님, 지운 Kenney `rug-rectangle` 구역 깔개 대신).
 * 발자국은 지운 깔개와 같다(`office-props.ts`의 옛 `zoneRugs()` — 긴 변 124 논리 px). 가운데는
 * 구역 원점 + (63.5, 33) — 6단계에 책상이 자리 동쪽으로 옮겨 가(얼굴이 카메라 쪽) 옛 가운데
 * (52.5)에서 11 동쪽. 의자(원점 + 14)~책상 끝(+ 119.5)을 덮고 세로 통로(x 210·350)는 안 덮는다.
 * 구역 팻말(`ZONE_SIGNS`)도 같은 가운데. 색은 구역마다 `TEAM_COLORS[z].rug`.
 */

import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { TILE, ZONE_ORIGINS } from "../render/office-layout.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";

/** 깔개 가운데 x — 구역 원점 + 이 값(논리 px). */
const RUG_CENTER_X = 63.5;
/** 지운 깔개 발자국(논리 px) — 긴 변 124, 짧은 변은 GLB 비율(0.92/1.57) 그대로. */
const RUG_WIDTH = 124;
const RUG_DEPTH = (RUG_WIDTH * 0.92) / 1.57;
/** 두께(월드) — 바닥(y 0)과 겹쳐 깜빡이지 않을 만큼. */
const RUG_THICKNESS = 0.02;
/**
 * 윗면 높이(월드) — 지운 깔개가 쓰던 맞춤 배율(긴 변 124px ÷ 타일 16 ÷ GLB 긴 변 1.57 ≈
 * 4.9363) × GLB 두께(0.01)와 같다.
 */
const RUG_TOP_HEIGHT = (RUG_WIDTH / TILE / 1.57) * 0.01;

export function buildZoneRugs(): { readonly group: Group; dispose(): void } {
  const group = new Group();
  const geometry = new BoxGeometry(
    RUG_WIDTH / TILE,
    RUG_THICKNESS,
    RUG_DEPTH / TILE,
  );
  const materials: MeshStandardMaterial[] = [];
  ZONE_ORIGINS.forEach((origin, zone) => {
    const color = TEAM_COLORS[zone];
    if (color === undefined) throw new Error(`TEAM_COLORS[${zone}] 없음`);
    const material = new MeshStandardMaterial({
      color: color.rug,
      roughness: 0.95,
    });
    materials.push(material);
    const center = worldOf({ x: origin.x + RUG_CENTER_X, y: origin.y + 33 });
    const mesh = new Mesh(geometry, material);
    mesh.name = `zone-rug-${zone}`;
    mesh.position.set(center.x, RUG_TOP_HEIGHT - RUG_THICKNESS / 2, center.z);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    group.add(mesh);
  });
  return {
    group,
    dispose() {
      geometry.dispose();
      for (const material of materials) material.dispose();
      group.clear();
    },
  };
}
