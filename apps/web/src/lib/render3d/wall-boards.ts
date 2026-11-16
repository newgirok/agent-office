/**
 * 북쪽 벽 물건 — Kenney 키트에 없는 4단계 벽 물건(게시판·시계·우편함·화이트보드)을 코드
 * 도형으로(새 에셋 아님). 상자 하나·무광 재질은 팻말 판(`signs.ts`)과 같이 쓴다.
 */

import { CylinderGeometry, Group, type Material, Mesh } from "three";
import { ZONE_SLOTS } from "../render/office-layout.ts";
import { worldOf } from "../render/view-fit.ts";
import { WALL_FACE } from "./office-props.ts";
import { matte, slab } from "./signs.ts";

/** 북쪽 벽 판 — 가운데 x(논리 px)·높이·폭·높이(월드). 4단계 그림 자리·크기 그대로. */
function wallSlab(
  x: number,
  y: number,
  size: readonly [number, number, number],
  material: Material,
): Mesh {
  const at = worldOf({ x, y: 0 });
  return slab(size, material, [at.x, y, WALL_FACE + size[2] / 2]);
}

function clock(x: number, y: number, rim: Material, face: Material): Group {
  const group = new Group();
  const at = worldOf({ x, y: 0 });
  group.position.set(at.x, y, WALL_FACE);
  for (const [radius, depth, material] of [
    [0.34, 0.06, rim],
    [0.29, 0.07, face],
  ] as const) {
    const disc = new Mesh(
      new CylinderGeometry(radius, radius, depth, 24),
      material,
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.z = depth / 2;
    disc.castShadow = true;
    group.add(disc);
  }
  // 바늘 — 10시 10분.
  for (const [length, angle] of [
    [0.16, Math.PI / 3],
    [0.24, -Math.PI / 3],
  ] as const) {
    const hand = slab([0.035, length, 0.02], rim, [0, 0, 0.08]);
    hand.geometry.translate(0, length / 2, 0);
    hand.rotation.z = angle;
    group.add(hand);
  }
  return group;
}

export function buildWallBoards(): Group {
  const group = new Group();
  const wood = matte("#8e5f3d");
  const dark = matte("#3a3745");
  const mailX =
    ZONE_SLOTS.mailbox.reduce((sum, p) => sum + p.x, 0) /
    ZONE_SLOTS.mailbox.length;
  group.add(
    // 게시판(4단계 x 70, 22×16) — 코르크에 나무 틀.
    wallSlab(81, 1.35, [1.375, 1, 0.05], wood),
    wallSlab(81, 1.35, [1.2, 0.84, 0.07], matte("#c69c6d")),
    // 우편함(4단계 x 198, 24×16) — 우편 칸 앞 벽, 칸 구멍 3 × 2.
    wallSlab(mailX, 1.15, [1.5, 1, 0.3], wood),
    // 화이트보드(4단계 x 396, 38×19) — 회의실 벽.
    wallSlab(415, 1.3, [2.375, 1.2, 0.05], matte("#a9b4b8")),
    wallSlab(415, 1.3, [2.2, 1.04, 0.07], matte("#f4f6f6")),
    clock(143.5, 1.95, dark, matte("#fbf1dc")),
  );
  for (const row of [0, 1]) {
    for (const col of [-1, 0, 1]) {
      group.add(
        wallSlab(mailX + col * 7, 1.36 - row * 0.4, [0.32, 0.12, 0.31], dark),
      );
    }
  }
  return group;
}
