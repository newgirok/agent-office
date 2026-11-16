/**
 * 직교 카메라에 화면 맞춤(`lib/render/view-fit.ts`)을 넣는다 — 방 가운데를 시제품 방향에서
 * 내려다보고, 방 전체가 드는 반폭·반높이로. 오버레이의 `fit.project`와 같은 투영이 된다.
 */

import type { OrthographicCamera } from "three";
import type { ViewFit } from "../render/view-fit.ts";
import { CAMERA_DIRECTION } from "../render/view-fit.ts";

/** 방 가운데에서 카메라까지 — 직교라 구도에는 영향이 없고 near·far 안에만 들면 된다. */
const CAMERA_DISTANCE = 50;

export function applyViewFit(camera: OrthographicCamera, fit: ViewFit): void {
  camera.left = -fit.halfWidth;
  camera.right = fit.halfWidth;
  camera.top = fit.halfHeight;
  camera.bottom = -fit.halfHeight;
  camera.near = 0.1;
  camera.far = 200;
  camera.zoom = 1;
  camera.position.set(
    fit.target.x + CAMERA_DIRECTION.x * CAMERA_DISTANCE,
    fit.target.y + CAMERA_DIRECTION.y * CAMERA_DISTANCE,
    fit.target.z + CAMERA_DIRECTION.z * CAMERA_DISTANCE,
  );
  camera.lookAt(fit.target.x, fit.target.y, fit.target.z);
  camera.updateProjectionMatrix();
  // 그리기 전에도 project()가 맞게 — 렌더러도 그릴 때 다시 부른다.
  camera.updateMatrixWorld();
}
