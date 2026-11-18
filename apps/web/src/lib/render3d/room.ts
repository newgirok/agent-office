/**
 * 방 — 월드 1 = 1타일, 바닥은 x `[0, 30]`·z `[0, 18]`(논리 좌표 그대로, `view-fit.ts`의
 * `worldOf`), 윗면이 y = 0. 8단계 90년대 사무실(설계 §2·§3): 그레이지 카펫 타일 바닥, 방 밖은
 * 같은 건물 층의 어두운 카펫(`room-floor.ts`), 두께 있는 벽 단면(`room-walls.ts`), 형광등 빛
 * 셋(차가운 하늘빛·거의 위에서 내리는 주광·약한 보조). 주광만 그림자를 드리운다(굽기).
 */

import {
  BoxGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
} from "three";
import { ROOM } from "../render/view-fit.ts";
import {
  BUILDING_CARPET,
  buildBuildingFloor,
  carpetTexture,
  type MakeCanvas,
  ROOM_CARPET,
} from "./room-floor.ts";
import { buildWallShell } from "./room-walls.ts";

/** 방 밖 단색 — 건물 바닥이 끝나는 곳(아주 높은 창의 먼 끝)·렌더러가 뜨기 전 CSS 사무실 영역
 * 배경과 같다. 비네트가 어둡게 하는 창 가장자리 색에 맞춘 건물 바닥보다 어두운 같은 계열. */
export const ROOM_BACKGROUND = "#3a3935";

const FLOOR_THICKNESS = 0.06;

const CENTER_X = ROOM.width / 2;
const CENTER_Z = ROOM.depth / 2;

function buildFloor(makeCanvas: MakeCanvas): Mesh {
  const side = new MeshStandardMaterial({
    color: BUILDING_CARPET,
    roughness: 0.95,
  });
  const map = carpetTexture(ROOM_CARPET, ROOM.width, ROOM.depth, makeCanvas);
  if (map !== null) map.anisotropy = 4;
  const top = new MeshStandardMaterial({
    ...(map === null ? { color: ROOM_CARPET } : { map }),
    roughness: 0.95,
  });
  // BoxGeometry 면 순서: +x, −x, +y(윗면), −y, +z, −z.
  const floor = new Mesh(
    new BoxGeometry(ROOM.width, FLOOR_THICKNESS, ROOM.depth),
    [side, side, top, side, side, side],
  );
  floor.name = "room-floor";
  floor.position.set(CENTER_X, -FLOOR_THICKNESS / 2, CENTER_Z);
  floor.receiveShadow = true;
  return floor;
}

/** 방 가운데를 향하는 방향광 — `direction`은 가운데에서 빛 쪽. */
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

/**
 * 주광(형광등) — 거의 위에서, 남쪽(조금 동쪽)으로 기운 차가운 흰빛. 6단계 면 순서(윗면 >
 * 남쪽을 보는 면 > 동쪽을 보는 면)는 기운 각도로 남기고, 그림자는 짧고 옅게(진하기 0.55·
 * 반경 6 — 형광등 사무실은 그림자 대비가 낮다). 그림자 카메라가 방 전체(벽 높이까지)를 덮는다.
 */
function buildSun(): DirectionalLight {
  const sun = directional("#f4f7fa", 1.7, [1, 6, 2], 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // 바닥 대각선 반(약 17.5) + 벽 여유.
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
  sun.shadow.radius = 6;
  sun.shadow.intensity = 0.55;
  return sun;
}

/** 방 — `makeCanvas`는 카펫 무늬 캔버스(없으면 바탕색만). */
export function buildRoom(makeCanvas: MakeCanvas): Group {
  const room = new Group();
  room.add(
    buildFloor(makeCanvas),
    buildBuildingFloor(makeCanvas),
    buildWallShell(),
  );

  // 형광등 사무실 — 위·아래 차이가 작은 차가운 하늘빛 + 주광 + 약한 보조광.
  room.add(new HemisphereLight("#eef2f4", "#7b7a76", 1.35));
  const sun = buildSun();
  const fill = directional("#e8eef8", 0.45, [-6, 5, 8], 30);
  // 방향광의 target은 장면에 있어야 행렬이 갱신된다.
  room.add(sun, sun.target, fill, fill.target);
  return room;
}
