/**
 * 방 — 월드 1 = 1타일, 사무실 30×18타일이 바닥(x·z 평면, 가운데가 원점)이다.
 * 지금은 뼈대: 바닥 + 확인용 상자 하나 + 하늘빛(시제품 값). 디오라마 바닥·받침·
 * 빛으로 자라면서 상자는 지운다.
 */

import {
  BoxGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
} from "three";

export const ROOM_WIDTH = 30;
export const ROOM_DEPTH = 18;

export function buildRoom(): Group {
  const room = new Group();

  const floor = new Mesh(
    new PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH),
    new MeshLambertMaterial({ color: "#b98b5f" }),
  );
  floor.rotation.x = -Math.PI / 2;
  room.add(floor);

  const box = new Mesh(
    new BoxGeometry(2, 2, 2),
    new MeshLambertMaterial({ color: "#5b8fd6" }),
  );
  box.position.y = 1;
  room.add(box);

  room.add(new HemisphereLight("#fff1dc", "#5a4a3e", 1.15));
  return room;
}
