/**
 * three.js 렌더러 — 화면(`office-view.tsx`)이 동적 import로만 부른다(별도 청크).
 * 지금은 뼈대: 방(`room.ts`)을 고정 직교 카메라로 30fps 상한 루프에서 그린다.
 * 가구·캐릭터 에셋은 마운트 뒤 기다리지 않고 읽기 시작한다(로딩 중에도 방은 그려진다).
 * WebGL이 없는 jsdom에서는 테스트하지 않는다(실제 브라우저 스크린숏으로 확인).
 * WebGL 컨텍스트를 못 만들면 reject — 화면의 에러 경계가 받는다.
 */

import {
  type BufferGeometry,
  Color,
  type Material,
  Mesh,
  type Object3D,
  OrthographicCamera,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import type { OfficeRenderer } from "../render/office-renderer.ts";
import type { ScaleFit } from "../render/scale.ts";
import { loadOfficeAssets, type OfficeAssets } from "./asset-loader.ts";
import { createFrameLoop, MAX_FPS } from "./frame-loop.ts";
import { buildRoom } from "./room.ts";

/** 카메라가 방을 내려다보는 방향(시제품 값). */
const CAMERA_DIRECTION = new Vector3(1, 0.86, 1).normalize();
const CAMERA_DISTANCE = 60;
/** 고정 구도 — 30×18 바닥(대각 투영 반폭 약 17)이 5:3 화면에 들어온다. */
const VIEW_HALF_WIDTH = 18;
const VIEW_HALF_HEIGHT = (VIEW_HALF_WIDTH * 3) / 5;

function isMesh(
  object: Object3D,
): object is Mesh<BufferGeometry, Material | Material[]> {
  return object instanceof Mesh;
}

function disposeObject(root: Object3D): void {
  root.traverse((object) => {
    if (!isMesh(object)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) {
      if ("map" in material && material.map instanceof Texture) {
        material.map.dispose(); // 캐릭터 GLB의 colormap 텍스처
      }
      material.dispose();
    }
  });
}

function disposeAssets(assets: OfficeAssets): void {
  for (const root of assets.furniture.values()) disposeObject(root);
  for (const root of assets.characters.values()) disposeObject(root);
}

export function mountThreeRenderer(
  host: HTMLElement,
  options: { reducedMotion: boolean },
): Promise<OfficeRenderer> {
  void options; // 움직임 줄이기는 캐릭터 애니메이션이 생기면 쓴다.
  // WebGL 컨텍스트를 못 만들어 던져도 동기 throw가 아니라 reject로 나가게.
  return Promise.resolve().then(() => mount(host));
}

function mount(host: HTMLElement): OfficeRenderer {
  const renderer = new WebGLRenderer({
    antialias: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  host.appendChild(canvas);

  const scene = new Scene();
  scene.background = new Color("#3a4052");
  scene.add(buildRoom());

  const camera = new OrthographicCamera(
    -VIEW_HALF_WIDTH,
    VIEW_HALF_WIDTH,
    VIEW_HALF_HEIGHT,
    -VIEW_HALF_HEIGHT,
    0.1,
    200,
  );
  camera.position.copy(CAMERA_DIRECTION).multiplyScalar(CAMERA_DISTANCE);
  camera.lookAt(0, 0, 0);

  // 에셋은 기다리지 않는다 — 다 읽기 전에도 방은 그려진다. 장면에 놓는 일은 가구·캐릭터
  // 단계가 한다. loadOfficeAssets는 reject하지 않는다(실패한 파일만 빠진다).
  let assets: OfficeAssets | null = null;
  let destroyed = false;
  void loadOfficeAssets().then((loaded) => {
    if (destroyed) disposeAssets(loaded);
    else assets = loaded;
  });

  const ticker = createFrameLoop({
    maxFps: MAX_FPS,
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  });

  function render(): void {
    renderer.render(scene, camera);
  }

  return {
    draw() {
      render();
    },
    setScale(fit: ScaleFit) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(fit.cssWidth, fit.cssHeight);
      render(); // 크기를 바꾸면 버퍼가 비므로 — 멈춘 동안에도 빈 화면이 남지 않게.
    },
    ticker,
    destroy() {
      destroyed = true;
      ticker.stop();
      disposeObject(scene);
      if (assets !== null) disposeAssets(assets);
      renderer.dispose();
      canvas.remove();
    },
  };
}
