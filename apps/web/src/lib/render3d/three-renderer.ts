/**
 * three.js 렌더러 — 화면(`office-view.tsx`)이 동적 import로만 부른다(별도 청크).
 * 방(`room.ts`)을 창에 꽉 차게 맞춘 직교 카메라(`camera-rig.ts`)로 30fps 상한 루프에서 그린다.
 * 가구·캐릭터 에셋은 마운트 뒤 기다리지 않고 읽기 시작한다(로딩 중에도 방은 그려진다).
 * 팻말은 글꼴(`sign-fonts-ready.ts`)이 준비된 뒤(로드 거부로 대체 글꼴 확정도 포함)에만
 * 그린다 — 그 전 setBoard로 들어온 board는 쌓아만 둔다(Review Focus 2).
 * 90년대 코드 도형 가구(`retro-build.ts` — 문짝 책상·CRT·칸막이 등)와 CRT 뒷면 상태 불빛은
 * 파일이 없어 곧바로 더하고, Kenney 가구(`furniture.ts`)는 에셋이 오면 더한다. 캐릭터(`character-pool.ts`)는 에셋 로딩이
 * 끝난 뒤부터(실패 포함 — 없는 모델은 캡슐) 그린다. 역할 모자(`role-hats.ts`)는 모양마다
 * InstancedMesh 하나 — 캐릭터를 맞춘 뒤·그리기 전에 머리 뼈 기준점을 옮겨 적는다. 정적 그림자는 굽기 한 번 —
 * 방·팻말을 더한 뒤, 가구가 오면, 팻말 판이 보이고 숨을 때 한 번 더(매 프레임 그림자 맵 갱신 없음).
 * WebGL이 없는 jsdom에서는 테스트하지 않는다(실제 브라우저 스크린숏으로 확인).
 * WebGL 컨텍스트를 못 만들면 reject — 화면의 에러 경계가 받는다.
 */

import {
  ACESFilmicToneMapping,
  type BufferGeometry,
  Color,
  Group,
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
import type { OfficeBoard } from "../render/team-seating.ts";
import type { ViewFit } from "../render/view-fit.ts";
import { CHARACTER_LOOKS } from "./asset-manifest.ts";
import { loadOfficeAssets, type OfficeAssets } from "./asset-loader.ts";
import { applyViewFit } from "./camera-rig.ts";
import { type CharacterPool, createCharacterPool } from "./character-pool.ts";
import { createCharacterView } from "./character-view.ts";
import { createFrameLoop, MAX_FPS } from "./frame-loop.ts";
import { buildFurniture } from "./furniture.ts";
import { pickLook } from "./look.ts";
import { createMonitorScreens } from "./monitor-screens.ts";
import { PROPS } from "./office-props.ts";
import { PARTITION_SEGMENTS } from "./partition-layout.ts";
import { renderPixelRatio } from "./pixel-budget.ts";
import { buildRetroFurniture } from "./retro-build.ts";
import { createHatRack } from "./role-hats.ts";
import { buildRoom, ROOM_BACKGROUND } from "./room.ts";
import { createSignBoards, domSignCanvas } from "./sign-boards.ts";
import { createSignFontsReady } from "./sign-fonts-ready.ts";
import { buildWallBoards } from "./wall-boards.ts";
import { buildZoneRugs } from "./zone-rugs.ts";

/** 그리기 사이 시간 상한(ms) — 숨김에서 돌아와도 애니메이션이 한꺼번에 튀지 않게. */
const MAX_DRAW_GAP_MS = 250;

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
        material.map.dispose(); // 캐릭터 colormap·카펫 텍스처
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
  // WebGL 컨텍스트를 못 만들어 던져도 동기 throw가 아니라 reject로 나가게.
  return Promise.resolve().then(() => mount(host, options.reducedMotion));
}

/** 프레임의 외형 seed → 실제로 읽힌 모델(없으면 null — 캡슐로 그린다). */
function sourceFor(assets: OfficeAssets, seed: number) {
  const look = pickLook(seed, CHARACTER_LOOKS);
  const model = look === null ? undefined : assets.characters.get(look.model);
  return look === null || model === undefined
    ? null
    : { model, recolor: look.recolor };
}

function mount(host: HTMLElement, reducedMotion: boolean): OfficeRenderer {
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
  const zoneRugs = buildZoneRugs();
  const signs = createSignBoards({
    makeCanvas: domSignCanvas(host.ownerDocument),
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  scene.add(
    buildRoom(() => host.ownerDocument.createElement("canvas")),
    signs.group,
    buildWallBoards(),
    zoneRugs.group,
  );
  // 정적 그림자 — 지금 한 번 굽고, 가구가 오면 다시 한 번.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // 컨텍스트가 복구되면(드라이버 리셋·GPU TDR) three는 needsUpdate=false를 그대로 되살려
  // 그림자 맵이 빈 채로 남는다 — three의 복구 리스너 뒤에 돌며 다시 굽게 한다. 팻말 면도
  // 키를 비워 다음 setBoard가 캔버스를 다시 그려 텍스처를 새로 올리게 한다.
  const rebakeShadows = (): void => {
    renderer.shadowMap.needsUpdate = true;
    signs.invalidate();
  };
  canvas.addEventListener("webglcontextrestored", rebakeShadows);

  // 구도는 장면이 곧바로 부르는 setViewport가 정한다.
  const camera = new OrthographicCamera();

  const retro = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
  const screens = createMonitorScreens();
  scene.add(retro.group, screens.group);
  let furniture: ReturnType<typeof buildFurniture> | null = null;
  const people = new Group();
  const hats = createHatRack();
  scene.add(people, hats.group);
  let pool: CharacterPool | null = null;
  let lastDraw: number | null = null;

  // 에셋은 기다리지 않는다 — 다 읽기 전에도 방은 그려진다. loadOfficeAssets는 reject하지
  // 않는다(실패한 파일만 빠지고, 없는 가구는 buildFurniture가 건너뛴다).
  let assets: OfficeAssets | null = null;
  let destroyed = false;

  // 팻말은 글꼴이 준비된 뒤(또는 로드가 거부돼 대체 글꼴로 확정된 뒤)에만 그린다
  // (Review Focus 2) — 그 전엔 setBoard로 들어오는 board를 쌓아만 둔다.
  const fontGate = createSignFontsReady<OfficeBoard>(
    host.ownerDocument.fonts,
    (board) => {
      if (destroyed) return;
      if (signs.update(board)) renderer.shadowMap.needsUpdate = true;
    },
  );

  void loadOfficeAssets().then((loaded) => {
    if (destroyed) {
      disposeAssets(loaded);
      return;
    }
    assets = loaded;
    furniture = buildFurniture(loaded.furniture, PROPS);
    scene.add(furniture.group);
    pool = createCharacterPool(people, (frame) =>
      createCharacterView(sourceFor(loaded, frame.look), loaded.clips, {
        reducedMotion,
        seed: frame.look,
        role: frame.roleIcon,
        hats,
      }),
    );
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
    draw(frames, now) {
      const gap =
        lastDraw === null || !Number.isFinite(now) ? 0 : now - lastDraw;
      if (Number.isFinite(now)) lastDraw = now;
      screens.set(deskScreens(frames));
      pool?.sync(frames, Math.min(MAX_DRAW_GAP_MS, Math.max(0, gap)) / 1000);
      hats.sync();
      render();
    },
    setBoard(board) {
      fontGate.setBoard(board);
    },
    setViewport(fit: ViewFit, dpr: number) {
      renderer.setPixelRatio(
        renderPixelRatio(fit.cssWidth, fit.cssHeight, dpr),
      );
      renderer.setSize(fit.cssWidth, fit.cssHeight);
      applyViewFit(camera, fit);
      render(); // 크기를 바꾸면 버퍼가 비므로 — 멈춘 동안에도 빈 화면이 남지 않게.
    },
    ticker,
    destroy() {
      destroyed = true;
      ticker.stop();
      // 가구·화면·깔개·팻말은 공유 geometry·재질·인스턴스 버퍼를 스스로 놓는다 — 장면에서 먼저 뺀다.
      if (furniture !== null) {
        scene.remove(furniture.group);
        furniture.dispose();
      }
      scene.remove(retro.group);
      retro.dispose();
      scene.remove(zoneRugs.group);
      zoneRugs.dispose();
      scene.remove(signs.group);
      signs.dispose();
      scene.remove(screens.group);
      screens.dispose();
      pool?.dispose(); // 모델 복제는 에셋과 모양·재질을 같이 쓴다 — 에셋 쪽에서 놓는다.
      scene.remove(hats.group);
      hats.dispose();
      disposeObject(scene);
      if (assets !== null) disposeAssets(assets);
      canvas.removeEventListener("webglcontextrestored", rebakeShadows);
      renderer.dispose();
      canvas.remove();
    },
  };
}
