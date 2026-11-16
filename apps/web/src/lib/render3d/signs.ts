/**
 * 팻말·벽에 거는 판 — 코드 도형(새 에셋 아님). 글자는 DOM 오버레이가 판 가운데에 얹는다.
 * - `buildSigns`: 구역 팻말 판 4(나무 기둥 + 크림 판, `SIGN_FOOTPRINTS` 자리)와 북쪽 벽의
 *   `+N팀` 판(`TEAM_OVERFLOW`). 팻말 판은 남쪽(카메라 쪽 반)을 본다 — 발자국이 얇아야
 *   책상 줄과 복도 사이에 들어가서 비스듬히 돌리지 않는다.
 * - `buildWallBoards`: Kenney 키트에 없는 4단계 벽 물건 — 게시판·시계·우편함·화이트보드.
 */

import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
} from "three";
import {
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  TILE,
  ZONE_SLOTS,
} from "../render/office-layout.ts";
import { worldOf } from "../render/view-fit.ts";
import {
  SIGN_PLATE_HEIGHT,
  TEAM_PLAQUE_HEIGHT,
} from "../render/world-heights.ts";
import { SIGN_FOOTPRINTS, WALL_FACE } from "./office-props.ts";

function matte(color: string): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.85 });
}

/** 상자 하나 — 가운데 (x, y, z), 그림자를 드리우고 받는다. */
function slab(
  size: readonly [number, number, number],
  material: Material,
  at: readonly [number, number, number],
): Mesh {
  const mesh = new Mesh(new BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 판 높이·두께(월드) — 시제품 판(0.26 × 배율 2.4)에 가깝게, 4단계 팻말 비율(64×10)로. */
const PLATE_HEIGHT = 0.55;
const PLATE_DEPTH = 0.08;
const POST_RADIUS = 0.05;

function zoneSign(width: number, wood: Material, cream: Material): Group {
  const sign = new Group();
  const bottom = SIGN_PLATE_HEIGHT - PLATE_HEIGHT / 2;
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.3);
    const post = new Mesh(
      new CylinderGeometry(POST_RADIUS, POST_RADIUS * 1.2, bottom, 8),
      wood,
    );
    post.position.set(x, bottom / 2, 0);
    post.castShadow = true;
    sign.add(post, slab([0.24, 0.05, 0.18], wood, [x, 0.025, 0]));
  }
  sign.add(
    slab([width, PLATE_HEIGHT, PLATE_DEPTH], wood, [0, SIGN_PLATE_HEIGHT, 0]),
    slab([width - 0.14, PLATE_HEIGHT - 0.14, PLATE_DEPTH + 0.01], cream, [
      0,
      SIGN_PLATE_HEIGHT,
      0,
    ]),
  );
  return sign;
}

export function buildSigns(): Group {
  const group = new Group();
  const wood = matte("#8e5f3d");
  const cream = matte("#fbf1dc");
  for (const { at, footprint } of SIGN_FOOTPRINTS) {
    const sign = zoneSign(footprint.width / TILE, wood, cream);
    const p = worldOf(at);
    sign.position.set(p.x, 0, p.z);
    group.add(sign);
  }
  // `+N팀` 판 — 북쪽 벽, 문 바로 왼쪽.
  const plaque = worldOf({
    x: TEAM_OVERFLOW.x + TEAM_OVERFLOW_SIZE.width / 2,
    y: 0,
  });
  const width = TEAM_OVERFLOW_SIZE.width / TILE;
  const height = TEAM_OVERFLOW_SIZE.height / TILE;
  const z = WALL_FACE + 0.03;
  group.add(
    slab([width, height, 0.06], wood, [plaque.x, TEAM_PLAQUE_HEIGHT, z]),
    slab([width - 0.1, height - 0.1, 0.07], cream, [
      plaque.x,
      TEAM_PLAQUE_HEIGHT,
      z,
    ]),
  );
  return group;
}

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
