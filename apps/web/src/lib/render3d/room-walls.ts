/**
 * 벽 단면(8단계 설계 §2) — 방 바닥 가장자리 바깥에 두께 `ROOM.wallThickness`의 상자.
 * 북·서쪽은 벽 높이 그대로(Kenney 벽 조각 바로 뒤), 남·동쪽은 낮게 잘라 낸 벽이라 시선을
 * 막지 않는다(심즈식 벽 내리기). 북쪽 벽은 문 자리를 비워 문 너머 건물 바닥이 보인다.
 * 위에는 어두운 단면 띠. 몸·띠는 각각 한 Mesh로 합친다(그리기 호출 2).
 */

import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DOOR, TILE } from "../render/office-layout.ts";
import { ROOM, type WorldPoint } from "../render/view-fit.ts";
import { WALL_PIECE_WIDTH } from "../render/world-heights.ts";

/** 남·동쪽 낮은 벽 높이(월드) — 앞줄 책상·사람 발을 가리지 않는 높이(시제품 0.32). */
export const CUT_WALL_HEIGHT = 0.32;

/** 벽 몸 — 설계 팔레트 벽 `#C6C2B4`. 단면 띠는 진한 회갈색. */
const WALL_BODY_COLOR = "#c6c2b4";
const WALL_CAP_COLOR = "#4a4640";
const CAP_THICKNESS = 0.02;

/** 북쪽 벽 문 구멍(월드) — 문 조각(`wall-doorway`, 문 x를 품은 조각) 가운데, 구멍 폭 약
 * 0.96(조각 GLB 0.51 × 배율), 위 끝 1.84(`world-heights.ts`의 문 위 끝). */
const DOOR_PIECE_CENTER =
  (Math.floor(DOOR.x / WALL_PIECE_WIDTH) + 0.5) * (WALL_PIECE_WIDTH / TILE);
export const DOOR_OPENING = {
  left: DOOR_PIECE_CENTER - 0.48,
  right: DOOR_PIECE_CENTER + 0.48,
  top: 1.84,
} as const;

export type WallSide = "north" | "west" | "south" | "east";

export interface WallBox {
  readonly side: WallSide;
  readonly min: WorldPoint;
  readonly max: WorldPoint;
}

function box(
  side: WallSide,
  [x0, y0, z0]: readonly [number, number, number],
  [x1, y1, z1]: readonly [number, number, number],
): WallBox {
  return {
    side,
    min: { x: x0, y: y0, z: z0 },
    max: { x: x1, y: y1, z: z1 },
  };
}

/** 벽 상자 목록(three를 모르는 값) — `room.test.ts`가 높이·두께·문 자리를 본다. */
export function wallShellBoxes(): readonly WallBox[] {
  const { width: w, depth: d, wallHeight: h, wallThickness: t } = ROOM;
  const c = CUT_WALL_HEIGHT;
  const door = DOOR_OPENING;
  return [
    box("north", [-t, 0, -t], [door.left, h, 0]),
    box("north", [door.right, 0, -t], [w, h, 0]),
    box("north", [door.left, door.top, -t], [door.right, h, 0]),
    box("west", [-t, 0, 0], [0, h, d]),
    box("south", [-t, 0, d], [w + t, c, d + t]),
    box("east", [w, 0, -t], [w + t, c, d]),
  ];
}

function geometryOf(min: WorldPoint, max: WorldPoint): BufferGeometry {
  return new BoxGeometry(max.x - min.x, max.y - min.y, max.z - min.z).translate(
    (min.x + max.x) / 2,
    (min.y + max.y) / 2,
    (min.z + max.z) / 2,
  );
}

/** 상자 조각을 한 geometry로 — 조각은 합친 뒤 놓는다. */
function merged(pieces: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  if (geometry === null) throw new Error("벽 조각을 합치지 못했다");
  return geometry;
}

export function buildWallShell(): Group {
  const boxes = wallShellBoxes();
  const body = new Mesh(
    merged(boxes.map((b) => geometryOf(b.min, b.max))),
    new MeshStandardMaterial({ color: WALL_BODY_COLOR, roughness: 0.9 }),
  );
  body.name = "wall-shell-body";
  body.castShadow = true;
  body.receiveShadow = true;
  // 단면 띠 — 상자마다 윗면 바로 위 얇은 판(문 위 상자는 북쪽 벽 띠와 같은 높이라 겹쳐도 같다).
  const cap = new Mesh(
    merged(
      boxes.map((b) =>
        geometryOf(
          { ...b.min, y: b.max.y },
          { ...b.max, y: b.max.y + CAP_THICKNESS },
        ),
      ),
    ),
    new MeshBasicMaterial({ color: WALL_CAP_COLOR }),
  );
  cap.name = "wall-shell-cap";
  const group = new Group();
  group.add(body, cap);
  return group;
}
