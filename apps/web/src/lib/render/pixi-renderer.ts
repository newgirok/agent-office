/**
 * PixiJS 렌더러 — 설계 §3.1·§5.7. `pixi.js`를 import하는 유일한 파일이다.
 *
 * 바닥·가구는 시작 때 한 번 고정 컨테이너에 그리고, `draw`마다 캐릭터·모니터
 * 화면·아이콘만 `planScene` 순서로 다시 놓는다. 텍스처는 늘 우리 RGBA 버퍼에서
 * 만든다(URL 없음 — S7). 상태는 텍스처 캐시·스프라이트 풀뿐이다.
 * WebGL이 없는 jsdom에서는 단위 테스트하지 않는다(실제 브라우저 스크린숏으로 확인).
 */

// 데스크톱 앱의 CSP(script에 unsafe-eval 없음)에서도 WebGL 셰이더를 만들 수
// 있게 — pixi.js 공식 방법(컨트롤러 결정, Ruling 12). 메인 번들이 아니라
// 이 파일이 만드는 pixi 청크에만 들어간다(동적 import — office-view.tsx).
import "pixi.js/unsafe-eval";
import {
  Application,
  BufferImageSource,
  Container,
  Sprite,
  Texture,
  TextureStyle,
} from "pixi.js";
import { characterFrameKey, composeCharacter } from "./bake-cache.ts";
import type { CharacterFrame } from "./director.ts";
import { DESKS, OFFICE_HEIGHT, OFFICE_WIDTH } from "./office-layout.ts";
import { PLACEMENTS } from "./office-placements.ts";
import type { ScaleFit } from "./scale.ts";
import { characterOrigin, iconOrigin, planScene } from "./scene-plan.ts";
import {
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
  ICON_SPRITES,
} from "./sprites/character-sprites.ts";
import { MONITOR_SCREENS, OFFICE_SPRITES } from "./sprites/office-sprites.ts";
import type { MonitorScreen } from "./sprites/office-sprites.ts";
import { BASE_PALETTE } from "./sprites/palette.ts";
import type { SpriteDef } from "./sprites/sprite.ts";
import { spriteToRgba } from "./sprites/sprite.ts";
import { createTextureCache } from "./texture-cache.ts";

export interface OfficeRenderer {
  draw(frames: readonly CharacterFrame[]): void;
  /** backing store = 480·288·fit.scale 기기 픽셀(resolution 1), CSS 크기는 fit.cssWidth/Height. */
  setScale(fit: ScaleFit): void;
  readonly ticker: {
    add(fn: () => void): void;
    start(): void;
    stop(): void;
    readonly started: boolean;
  };
  destroy(): void;
}

const MAX_FPS = 12;

function textureFrom(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Texture {
  const source = new BufferImageSource({
    resource: rgba,
    width,
    height,
    format: "rgba8unorm",
    scaleMode: "nearest",
  });
  return new Texture({ source });
}

function bake(def: SpriteDef): Texture {
  return textureFrom(spriteToRgba(def, BASE_PALETTE), def.width, def.height);
}

function bakeAll<K extends string>(
  defs: Readonly<Record<K, SpriteDef>>,
): Map<K, Texture> {
  const out = new Map<K, Texture>();
  for (const [name, def] of Object.entries(defs) as [K, SpriteDef][]) {
    out.set(name, bake(def));
  }
  return out;
}

/** 바닥·가구 — `PLACEMENTS` 순서 그대로(뒤에서 앞). */
function buildBackground(textures: Map<string, Texture>): Container {
  const layer = new Container();
  for (const placement of PLACEMENTS) {
    const texture = textures.get(placement.sprite);
    if (texture === undefined) continue;
    const sprite = new Sprite(texture);
    sprite.position.set(placement.x, placement.y);
    layer.addChild(sprite);
  }
  return layer;
}

/** 필요한 만큼 스프라이트를 꺼내 쓰고, 남은 것은 다음 `draw`에 다시 쓴다. */
function createPool(): { take(texture: Texture): Sprite; reset(): void } {
  const sprites: Sprite[] = [];
  let used = 0;
  return {
    take(texture) {
      let sprite = sprites[used];
      if (sprite === undefined) {
        sprite = new Sprite(texture);
        sprites.push(sprite);
      }
      sprite.texture = texture;
      used += 1;
      return sprite;
    },
    reset() {
      used = 0;
    },
  };
}

export async function mountPixiRenderer(
  host: HTMLElement,
): Promise<OfficeRenderer> {
  // 텍스처를 만들기 전에 — 키워도 흐려지지 않게(§3.1).
  TextureStyle.defaultOptions.scaleMode = "nearest";

  const app = new Application();
  await app.init({
    width: OFFICE_WIDTH,
    height: OFFICE_HEIGHT,
    resolution: 1,
    roundPixels: true,
    antialias: false,
    hello: false,
  });
  app.ticker.maxFPS = MAX_FPS;
  app.canvas.style.imageRendering = "pixelated";
  app.canvas.style.display = "block";
  host.appendChild(app.canvas);

  const office = bakeAll(OFFICE_SPRITES);
  const screens = bakeAll<MonitorScreen>(MONITOR_SCREENS);
  const icons = bakeAll(ICON_SPRITES);
  const dispose = (texture: Texture) => texture.destroy(true);
  const characters = createTextureCache<Texture>({ max: 512, dispose }); // 상한(§3.8)

  const scene = new Container();
  const actors = new Container();
  app.stage.addChild(scene);
  scene.addChild(buildBackground(office), actors);

  const characterPool = createPool();
  const iconPool = createPool();
  const monitorSprites = DESKS.map(
    (desk) => new Sprite({ position: desk.monitor }),
  );

  /** 같은 모습·자세·프레임은 한 번만 굽는다. 굽지 못하면 null(그 캐릭터만 건너뜀). */
  function characterTexture(f: CharacterFrame): Texture | null {
    const key = characterFrameKey(f.look, f.pose, f.frame);
    try {
      return characters.get(key, () => {
        const rgba = composeCharacter(f.look, f.pose, f.frame);
        return textureFrom(rgba, CHARACTER_WIDTH, CHARACTER_HEIGHT);
      });
    } catch {
      return null;
    }
  }

  function place(sprite: Sprite, at: { x: number; y: number }): void {
    sprite.position.set(at.x, at.y);
    actors.addChild(sprite);
  }

  function draw(frames: readonly CharacterFrame[]): void {
    actors.removeChildren();
    characterPool.reset();
    iconPool.reset();
    const plan = planScene(frames);
    const [skipped, liveKeys] = [new Set<CharacterFrame>(), new Set<string>()];
    for (const item of plan.items) {
      if (item.kind === "monitor") {
        const sprite = monitorSprites[item.deskId];
        const texture = screens.get(item.screen) ?? screens.get("off");
        if (sprite === undefined || texture === undefined) continue;
        sprite.texture = texture;
        actors.addChild(sprite);
        continue;
      }
      liveKeys.add(characterFrameKey(item.frame.look, item.frame.pose, 0));
      liveKeys.add(characterFrameKey(item.frame.look, item.frame.pose, 1));
      const texture = characterTexture(item.frame);
      if (texture === null) {
        skipped.add(item.frame);
        continue;
      }
      place(characterPool.take(texture), characterOrigin(item.frame));
    }
    for (const f of plan.icons) {
      const texture = f.icon === null ? undefined : icons.get(f.icon);
      const def = f.icon === null ? undefined : ICON_SPRITES[f.icon];
      if (skipped.has(f) || texture === undefined || def === undefined) {
        continue;
      }
      place(iconPool.take(texture), iconOrigin(f, def));
    }
    characters.retain(liveKeys); // 배치 뒤 — 지금 쓰는 텍스처는 liveKeys에 있다.
  }

  function setScale(fit: ScaleFit): void {
    // resolution 고정 1 — 분수 resolution(dpr 1.25 등)은 roundPixels가 가끔
    // 1기기픽셀 어긋나게 반올림한다(Ruling 16 확인). CSS 크기는 캔버스 style에
    // 직접 준다(autoDensity는 resolution 1 기준 크기를 쓰므로 안 씀).
    app.renderer.resize(OFFICE_WIDTH * fit.scale, OFFICE_HEIGHT * fit.scale, 1);
    app.canvas.style.width = `${fit.cssWidth}px`;
    app.canvas.style.height = `${fit.cssHeight}px`;
    scene.scale.set(fit.scale);
  }

  return {
    draw(frames) {
      try {
        draw(frames);
      } catch {
        // 그리기가 던져도 루프는 멈추지 않는다 — 다음 틱에 다시 그린다.
      }
    },
    setScale,
    ticker: {
      add: (fn) => app.ticker.add(() => fn()),
      start: () => app.ticker.start(),
      stop: () => app.ticker.stop(),
      get started() {
        return app.ticker.started;
      },
    },
    destroy() {
      app.destroy({ removeView: true }, { children: true });
      const owned = [
        ...office.values(),
        ...screens.values(),
        ...icons.values(),
      ];
      for (const texture of owned) texture.destroy(true);
      characters.retain(new Set()); // 아무 key도 살려 두지 않음 — 전부 dispose.
    },
  };
}
