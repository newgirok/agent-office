/**
 * 팻말 판 모양 — 코드 도형(새 에셋 아님). 글은 모른다: 판 앞면 글 텍스처는
 * `sign-boards.ts`가 크림 판 앞에 얹는다.
 * - `zoneSignShape`: 구역 팻말(나무 기둥·받침 + 강조색 테두리 + 크림 판). 남쪽(+z, 카메라 쪽
 *   반)을 본다 — 발자국이 얇아야 책상 줄과 복도 사이에 들어가서 비스듬히 돌리지 않는다.
 * - `plaqueShape`: 북쪽 벽에 거는 `+N팀` 판(나무 테두리 + 크림 판).
 * 상자 하나(`slab`)·무광 재질(`matte`)은 벽 물건(`wall-boards.ts`)도 쓴다.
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
  SIGN_FRAME,
  SIGN_PLATE_HEIGHT,
  SIGN_PLATE_TALL,
} from "../render/world-heights.ts";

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

/** 판(테두리) 두께(월드). 크림 판은 0.01 더 두꺼워 앞뒤로 테두리보다 조금 나온다. */
export const PLATE_DEPTH = 0.08;
export const CREAM_DEPTH = PLATE_DEPTH + 0.01;
const POST_RADIUS = 0.05;

export interface SignMaterials {
  readonly wood: Material;
  readonly frame: Material;
  readonly cream: Material;
}

/** 테두리 판 + 그 안쪽 크림 판 — 가운데 높이 `y`. */
function plate(
  width: number,
  tall: number,
  y: number,
  frame: Material,
  cream: Material,
): Mesh[] {
  const border = slab([width, tall, PLATE_DEPTH], frame, [0, y, 0]);
  border.name = "sign-frame";
  const inner = slab(
    [width - 2 * SIGN_FRAME, tall - 2 * SIGN_FRAME, CREAM_DEPTH],
    cream,
    [0, y, 0],
  );
  return [border, inner];
}

export function zoneSignShape(width: number, materials: SignMaterials): Group {
  const { wood, frame, cream } = materials;
  const sign = new Group();
  const bottom = SIGN_PLATE_HEIGHT - SIGN_PLATE_TALL / 2;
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
  sign.add(...plate(width, SIGN_PLATE_TALL, SIGN_PLATE_HEIGHT, frame, cream));
  return sign;
}

export function plaqueShape(
  width: number,
  height: number,
  materials: Omit<SignMaterials, "frame">,
): Group {
  const plaque = new Group();
  plaque.add(...plate(width, height, 0, materials.wood, materials.cream));
  return plaque;
}
