/**
 * 카메라 맞춤 — three 수학만(WebGL 없음). three 카메라로 투영한 CSS 좌표가
 * `fitView`의 `project`(three를 모르는 계산)와 같아야 오버레이가 3D와 맞는다.
 */

import { OrthographicCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { WorldPoint } from "../render/view-fit.ts";
import { ROOM, fitView } from "../render/view-fit.ts";
import { applyViewFit } from "./camera-rig.ts";

const ROOM_POINTS: readonly WorldPoint[] = [
  { x: 0, y: 0, z: 0 },
  { x: ROOM.width, y: 0, z: 0 },
  { x: 0, y: 0, z: ROOM.depth },
  { x: ROOM.width, y: 0, z: ROOM.depth },
  { x: 0, y: ROOM.wallHeight, z: 0 },
  { x: ROOM.width / 2, y: 0, z: ROOM.depth / 2 },
  { x: 6.5, y: 0.5, z: 5.6875 },
  { x: 21.25, y: 1.6, z: 3 },
  { x: 3, y: 0, z: 15.5 },
  { x: 27, y: 0, z: ROOM.depth + ROOM.wallThickness },
];

describe.each([
  [960, 576],
  [1920, 420],
])("applyViewFit(fitView(%i, %i))", (width, height) => {
  it("three 투영이 fit.project와 1e-6 안에서 같다", () => {
    const fit = fitView(width, height);
    const camera = new OrthographicCamera();
    applyViewFit(camera, fit);

    for (const p of ROOM_POINTS) {
      const ndc = new Vector3(p.x, p.y, p.z).project(camera);
      const css = fit.project(p);
      expect(Math.abs(((ndc.x + 1) / 2) * width - css.x)).toBeLessThan(1e-6);
      expect(Math.abs(((1 - ndc.y) / 2) * height - css.y)).toBeLessThan(1e-6);
    }
  });
});

it("근·원 평면 0.1·200, zoom 1, 방 가운데를 본다", () => {
  const fit = fitView(960, 576);
  const camera = new OrthographicCamera();
  camera.zoom = 3;
  applyViewFit(camera, fit);

  expect(camera.near).toBe(0.1);
  expect(camera.far).toBe(200);
  expect(camera.zoom).toBe(1);
  expect(camera.left).toBe(-fit.halfWidth);
  expect(camera.top).toBe(fit.halfHeight);
  const target = new Vector3(fit.target.x, fit.target.y, fit.target.z);
  expect(camera.position.distanceTo(target)).toBeCloseTo(50, 9);
});
