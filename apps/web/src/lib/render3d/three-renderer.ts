/**
 * three.js 렌더러 — 화면(`office-view.tsx`)이 동적 import로만 부른다(별도 청크).
 * 방(`room.ts`)을 창에 꽉 차게 맞춘 직교 카메라(`camera-rig.ts`)로 30fps 상한 루프에서 그린다.
 * 가구·캐릭터 에셋은 마운트 뒤 기다리지 않고 읽기 시작한다(로딩 중에도 방·팻말은 그려진다).
 * 가구(`furniture.ts`)·모니터 화면은 에셋이 오면 더한다. 정적 그림자는 굽기 한 번 —
 * 방·팻말을 더한 뒤, 가구가 오면 한 번 더(매 프레임 그림자 맵 갱신 없음).
 * WebGL이 없는 jsdom에서는 테스트하지 않는다(실제 브라우저 스크린숏으로 확인).
 * WebGL 컨텍스트를 못 만들면 reject — 화면의 에러 경계가 받는다.
 */

import {
  ACESFilmicToneMapping,
  type BufferGeometry,
  Color,
  Light,
  type Material,
  Mesh,
  type Object3D,
  OrthographicCamera,
  PCFShadowMap,
  Scene,
  Texture,
  WebGLRenderer,
} from "three";
import { deskScreens } from "../render/desk-screens.ts";
import type { OfficeRenderer } from "../render/office-renderer.ts";
import type { ViewFit } from "../render/view-fit.ts";
import { loadOfficeAssets, type OfficeAssets } from "./asset-loader.ts";
import { applyViewFit } from "./camera-rig.ts";
import { createFrameLoop, MAX_FPS } from "./frame-loop.ts";
import { buildFurniture } from "./furniture.ts";
import { createMonitorScreens } from "./monitor-screens.ts";
import { PROPS } from "./office-props.ts";
import { buildRoom, ROOM_BACKGROUND } from "./room.ts";
import { buildSigns, buildWallBoards } from "./signs.ts";

/** 기기 픽셀 비율 상한 — 고배율 화면에서 GPU 부담을 묶는다. */
const MAX_PIXEL_RATIO = 2;

function isMesh(
  object: Object3D,
): object is Mesh<BufferGeometry, Material | Material[]> {
  return object instanceof Mesh;
}

function disposeObject(root: Object3D): void {
  root.traverse((object) => {
    if (object instanceof Light) object.dispose(); // 해의 그림자 맵
    if (!isMesh(object)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) {
      if ("map" in material && material.map instanceof Texture) {
        material.map.dispose(); // 캐릭터 colormap·바닥 판자 텍스처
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
  // 시제품 값 — 따뜻한 빛 셋이 하얗게 날리지 않게 톤 매핑, 해 그림자.
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  host.appendChild(canvas);

  const scene = new Scene();
  scene.background = new Color(ROOM_BACKGROUND);
  scene.add(buildRoom(), buildSigns(), buildWallBoards());
  // 정적 그림자 — 지금 한 번 굽고, 가구가 오면 다시 한 번.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // 구도는 장면이 곧바로 부르는 setViewport가 정한다.
  const camera = new OrthographicCamera();

  const screens = createMonitorScreens();
  let furniture: ReturnType<typeof buildFurniture> | null = null;

  // 에셋은 기다리지 않는다 — 다 읽기 전에도 방은 그려진다. loadOfficeAssets는 reject하지
  // 않는다(실패한 파일만 빠지고, 없는 가구는 buildFurniture가 건너뛴다).
  let assets: OfficeAssets | null = null;
  let destroyed = false;
  void loadOfficeAssets().then((loaded) => {
    if (destroyed) {
      disposeAssets(loaded);
      return;
    }
    assets = loaded;
    furniture = buildFurniture(loaded.furniture, PROPS);
    scene.add(furniture.group);
    // 모니터 모델이 없으면 화면만 떠 있지 않게 뺀다.
    if (loaded.furniture.has("computer-screen")) scene.add(screens.group);
    renderer.shadowMap.needsUpdate = true;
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
    draw(frames) {
      screens.set(deskScreens(frames));
      render();
    },
    setViewport(fit: ViewFit, dpr: number) {
      const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
      renderer.setPixelRatio(Math.min(ratio, MAX_PIXEL_RATIO));
      renderer.setSize(fit.cssWidth, fit.cssHeight);
      applyViewFit(camera, fit);
      render(); // 크기를 바꾸면 버퍼가 비므로 — 멈춘 동안에도 빈 화면이 남지 않게.
    },
    ticker,
    destroy() {
      destroyed = true;
      ticker.stop();
      // 가구·화면은 공유 geometry·재질·인스턴스 버퍼를 스스로 놓는다 — 장면에서 먼저 뺀다.
      if (furniture !== null) {
        scene.remove(furniture.group);
        furniture.dispose();
      }
      scene.remove(screens.group);
      screens.dispose();
      disposeObject(scene);
      if (assets !== null) disposeAssets(assets);
      renderer.dispose();
      canvas.remove();
    },
  };
}
