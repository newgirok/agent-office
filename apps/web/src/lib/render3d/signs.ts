/**
 * 판 도형 조각 — 코드 도형(새 에셋 아님). 상자 하나(`slab`)·무광 재질(`matte`)은 명판·카드·
 * `+N팀` 판(`sign-boards.ts`)과 벽 물건(`wall-boards.ts`)이 같이 쓴다.
 */

import { BoxGeometry, type Material, Mesh, MeshStandardMaterial } from "three";

export function matte(color: string): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.85 });
}

/** 상자 하나 — 가운데 (x, y, z), 그림자를 드리우고 받는다. */
export function slab(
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
