/**
 * 방 — 월드 1 = 1타일, 바닥은 x `[0, 30]`·z `[0, 18]`(논리 좌표 그대로, `view-fit.ts`의
 * `worldOf`), 윗면이 y = 0. 시제품 디오라마: 코드로 그린 나무 판자 바닥 + 갈색 받침 +
 * 빛 셋(하늘빛·해·보조). 해는 그림자를 드리운다(굽기·벽·가구는 다음 단계).
 */

import {
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import { ROOM } from "../render/view-fit.ts";

/** 방 밖 단색 — 제목 띠(#3a3745)보다 한 단계 어두운 같은 계열. CSS 사무실 영역 배경과 같다. */
export const ROOM_BACKGROUND = "#2a2833";

const FLOOR_THICKNESS = 0.06;
/** 받침이 바닥 밖으로 나온 폭(시제품 0.12) — `ROOM.margin` 안. */
const BASE_LIP = 0.12;
/** 판자 무늬 한 장이 덮는 타일 수 — 한 장에 판자 줄 8개라 줄 하나가 1타일. */
const PLANK_TILE_SPAN = 8;

const CENTER_X = ROOM.width / 2;
const CENTER_Z = ROOM.depth / 2;

/** 나무 판자 무늬(시제품 그대로) — 512px 정사각형에 판자 줄 8개. */
function drawPlanks(g: CanvasRenderingContext2D): void {
  const rows = 8;
  const rowHeight = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -((r * 137) % 200);
    while (x < 512) {
      const length = 180 + ((r * 53 + x * 7) % 140);
      const lightness = 62 + ((r * 31 + Math.floor(x)) % 7) - 3;
      g.fillStyle = `hsl(30, 42%, ${lightness}%)`;
      g.fillRect(x, r * rowHeight, length, rowHeight);
      g.fillStyle = "rgba(80,50,30,0.35)";
      g.fillRect(x, r * rowHeight, 2, rowHeight);
      x += length;
    }
    g.fillStyle = "rgba(80,50,30,0.3)";
    g.fillRect(0, r * rowHeight, 512, 2);
  }
}

/** 판자 바닥 텍스처 — 이미지 파일·URL 없이 캔버스에 그린다. */
function plankTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  if (g !== null) drawPlanks(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(
    ROOM.width / PLANK_TILE_SPAN,
    ROOM.depth / PLANK_TILE_SPAN,
  );
  texture.anisotropy = 4;
  return texture;
}

function buildFloor(): Mesh {
  const side = new MeshStandardMaterial({ color: "#b98b5f", roughness: 0.9 });
  const top = new MeshStandardMaterial({
    map: plankTexture(),
    roughness: 0.75,
  });
  // BoxGeometry 면 순서: +x, −x, +y(윗면), −y, +z, −z.
  const floor = new Mesh(
    new BoxGeometry(ROOM.width, FLOOR_THICKNESS, ROOM.depth),
    [side, side, top, side, side, side],
  );
  floor.position.set(CENTER_X, -FLOOR_THICKNESS / 2, CENTER_Z);
  floor.receiveShadow = true;
  return floor;
}

function buildBase(): Mesh {
  const height = ROOM.baseDepth - FLOOR_THICKNESS;
  const base = new Mesh(
    new BoxGeometry(
      ROOM.width + BASE_LIP * 2,
      height,
      ROOM.depth + BASE_LIP * 2,
    ),
    new MeshStandardMaterial({ color: "#7a5a44", roughness: 0.95 }),
  );
  base.position.set(CENTER_X, -FLOOR_THICKNESS - height / 2, CENTER_Z);
  base.receiveShadow = true;
  return base;
}

/** 방 가운데를 향하는 방향광 — `direction`은 가운데에서 빛 쪽(시제품 값). */
function directional(
  color: string,
  intensity: number,
  direction: readonly [number, number, number],
  distance: number,
): DirectionalLight {
  const light = new DirectionalLight(color, intensity);
  const [dx, dy, dz] = direction;
  const length = Math.hypot(dx, dy, dz);
  light.position.set(
    CENTER_X + (dx / length) * distance,
    (dy / length) * distance,
    CENTER_Z + (dz / length) * distance,
  );
  light.target.position.set(CENTER_X, 0, CENTER_Z);
  return light;
}

/** 해 — 그림자 카메라가 방 전체(벽 높이까지)를 덮는다. */
function buildSun(): DirectionalLight {
  const sun = directional("#ffe0b8", 2.6, [5, 10, 4], 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // 바닥 대각선 반(약 17.5) + 벽·받침 여유.
  const half = Math.hypot(ROOM.width, ROOM.depth) / 2 + ROOM.wallHeight;
  Object.assign(sun.shadow.camera, {
    left: -half,
    right: half,
    top: half,
    bottom: -half,
    near: 1,
    far: 60,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  return sun;
}

export function buildRoom(): Group {
  const room = new Group();
  room.add(buildFloor(), buildBase());

  room.add(new HemisphereLight("#fff1dc", "#5a4a3e", 1.15));
  const sun = buildSun();
  const fill = directional("#b9cdf5", 0.45, [-6, 5, 8], 30);
  // 방향광의 target은 장면에 있어야 행렬이 갱신된다.
  room.add(sun, sun.target, fill, fill.target);
  return room;
}
