import { AnimationClip, Object3D } from "three";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import { loadOfficeAssets, type GltfLoad } from "./asset-loader.ts";
import {
  CHARACTER_LOOKS,
  FURNITURE_URLS,
  type FurnitureModel,
} from "./asset-manifest.ts";

const furnitureModels = Object.keys(FURNITURE_URLS) as FurnitureModel[];
const characterUrls = [...new Set(CHARACTER_LOOKS.map((look) => look.model))];

/** 가짜 로더 — `clips`가 URL마다 클립 이름(과 길이)을, `fail`이 실패할 URL을 정한다. */
function fakeLoad(options: {
  fail?: (url: string) => boolean;
  clips?: (url: string) => readonly AnimationClip[];
}): GltfLoad {
  return (url) =>
    options.fail?.(url) === true
      ? Promise.reject(new Error(`404 ${url}`))
      : Promise.resolve({
          scene: new Object3D(),
          animations: [...(options.clips?.(url) ?? [])],
        });
}

let errorSpy: MockInstance<typeof console.error>;

beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  errorSpy.mockRestore();
});

describe("loadOfficeAssets", () => {
  it("가구 파일 하나가 실패하면 그것만 빠지고 나머지 가구·캐릭터·클립은 다 있다", async () => {
    const broken = furnitureModels[0];
    if (broken === undefined) throw new Error("가구 모델이 없습니다");
    const assets = await loadOfficeAssets(
      fakeLoad({
        fail: (url) => url === FURNITURE_URLS[broken],
        clips: (url) =>
          characterUrls.includes(url) ? [new AnimationClip("idle", 1, [])] : [],
      }),
    );
    expect(assets.furniture.has(broken)).toBe(false);
    expect([...assets.furniture.keys()].sort()).toEqual(
      furnitureModels.filter((model) => model !== broken).sort(),
    );
    expect([...assets.characters.keys()]).toEqual(characterUrls);
    expect(assets.clips.map((clip) => clip.name)).toEqual(["idle"]);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("모든 파일이 실패해도 reject하지 않고 빈 Map·빈 배열, console.error는 한 번", async () => {
    const assets = await loadOfficeAssets(fakeLoad({ fail: () => true }));
    expect(assets.furniture.size).toBe(0);
    expect(assets.characters.size).toBe(0);
    expect(assets.clips).toEqual([]);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("로더가 동기로 던져도 reject하지 않는다", async () => {
    const throwing: GltfLoad = () => {
      throw new Error("boom");
    };
    const assets = await loadOfficeAssets(throwing);
    expect(assets.furniture.size).toBe(0);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("모두 성공하면 console.error를 부르지 않는다", async () => {
    await loadOfficeAssets(fakeLoad({}));
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("같은 이름 클립이 두 파일에 있으면 앞 파일 것 하나만", async () => {
    const [first, second] = characterUrls;
    if (first === undefined || second === undefined) {
      throw new Error("캐릭터 모델이 둘 이상 있어야 합니다");
    }
    const firstIdle = new AnimationClip("idle", 1, []);
    const assets = await loadOfficeAssets(
      fakeLoad({
        clips: (url) =>
          url === first
            ? [firstIdle]
            : url === second
              ? [
                  new AnimationClip("idle", 2, []),
                  new AnimationClip("walk", 1, []),
                ]
              : [],
      }),
    );
    expect(assets.clips.map((clip) => clip.name)).toEqual(["idle", "walk"]);
    expect(assets.clips[0]).toBe(firstIdle);
  });
});
