/**
 * 3D 에셋 로더 — `asset-manifest.ts`의 같은 출처 파일만 읽는다. 파일 하나가 404·깨짐이어도
 * 나머지는 그대로 쓰도록 **절대 reject하지 않는다**(실패한 파일은 빠지고 `console.error`
 * 한 번). 없는 가구는 빼고, 없는 캐릭터는 그리는 쪽이 대체로 그린다(Review Focus 1).
 */

import { type AnimationClip, LoadingManager, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  ANIMATION_URLS,
  CHARACTER_LOOKS,
  FURNITURE_URLS,
  type FurnitureModel,
  TEXTURE_URLS,
} from "./asset-manifest.ts";

export interface OfficeAssets {
  readonly furniture: ReadonlyMap<FurnitureModel, Object3D>;
  /** key = `CHARACTER_LOOKS[].model`. */
  readonly characters: ReadonlyMap<string, Object3D>;
  /** 캐릭터 모델 + `ANIMATION_URLS`의 클립 — 같은 이름은 앞의 것 하나만. */
  readonly clips: readonly AnimationClip[];
}

export type GltfLoad = (
  url: string,
) => Promise<{ scene: Object3D; animations: AnimationClip[] }>;

/** URL의 마지막 경로 조각(쿼리·해시 뺌). */
function fileNameOf(url: string): string {
  const path = url.split(/[?#]/, 1)[0] ?? "";
  return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * GLTFLoader — glTF가 가리키는 텍스처(`Textures/colormap.png` 등)는 GLB 옆 경로로 풀리는데,
 * 빌드에서는 파일 이름에 해시가 붙어 그 경로에 없다. 파일 이름이 `TEXTURE_URLS`에 있으면
 * 그 URL로 바꿔 끼운다.
 */
export function createGltfLoad(): GltfLoad {
  const manager = new LoadingManager();
  manager.setURLModifier((url) => {
    const name = fileNameOf(url);
    return Object.hasOwn(TEXTURE_URLS, name)
      ? (TEXTURE_URLS[name] ?? url)
      : url;
  });
  const loader = new GLTFLoader(manager);
  return async (url) => {
    const gltf = await loader.loadAsync(url);
    return { scene: gltf.scene, animations: gltf.animations };
  };
}

export async function loadOfficeAssets(
  load: GltfLoad = createGltfLoad(),
): Promise<OfficeAssets> {
  const failures: string[] = [];
  const attempt = async (url: string) => {
    try {
      return await load(url);
    } catch (error) {
      failures.push(`${url}: ${String(error)}`);
      return null;
    }
  };

  const furnitureEntries = Object.entries(FURNITURE_URLS) as [
    FurnitureModel,
    string,
  ][];
  const characterUrls = [...new Set(CHARACTER_LOOKS.map((look) => look.model))];
  const [furnitureLoaded, charactersLoaded, animationsLoaded] =
    await Promise.all([
      Promise.all(furnitureEntries.map(([, url]) => attempt(url))),
      Promise.all(characterUrls.map(attempt)),
      Promise.all(ANIMATION_URLS.map(attempt)),
    ]);

  const furniture = new Map<FurnitureModel, Object3D>();
  furnitureEntries.forEach(([model], index) => {
    const gltf = furnitureLoaded[index];
    if (gltf) furniture.set(model, gltf.scene);
  });
  const characters = new Map<string, Object3D>();
  characterUrls.forEach((url, index) => {
    const gltf = charactersLoaded[index];
    if (gltf) characters.set(url, gltf.scene);
  });
  const clips = new Map<string, AnimationClip>();
  for (const gltf of [...charactersLoaded, ...animationsLoaded]) {
    for (const clip of gltf?.animations ?? []) {
      if (!clips.has(clip.name)) clips.set(clip.name, clip);
    }
  }

  if (failures.length > 0) {
    console.error("3D 에셋 일부를 읽지 못했습니다 — 빼고 그립니다", failures);
  }
  return { furniture, characters, clips: [...clips.values()] };
}
