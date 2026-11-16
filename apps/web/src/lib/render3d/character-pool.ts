/**
 * 캐릭터 묶음 — 보이는(`visible`) 프레임만 key별 3D 캐릭터를 둔다. 처음 보는 key만 만들고,
 * 없어지거나 숨은 key는 parent에서 빼 놓는다. 그래서 숨은 팀이 많아도 3D 객체·믹서는 보이는
 * 수만큼이다(Review Focus 3).
 */

import type { Object3D } from "three";
import type { CharacterFrame } from "../render/director.ts";
import type { CharacterView } from "./character-view.ts";

export interface CharacterPool {
  sync(frames: readonly CharacterFrame[], dt: number): void;
  readonly size: number;
  dispose(): void;
}

export function createCharacterPool(
  parent: Object3D,
  make: (frame: CharacterFrame) => CharacterView,
): CharacterPool {
  const views = new Map<string, CharacterView>();

  function drop(key: string, view: CharacterView): void {
    parent.remove(view.object);
    view.dispose();
    views.delete(key);
  }

  return {
    sync(frames, dt) {
      const shown = new Set<string>();
      for (const frame of frames) {
        if (!frame.visible || shown.has(frame.key)) continue;
        shown.add(frame.key);
        let view = views.get(frame.key);
        if (view === undefined) {
          view = make(frame);
          views.set(frame.key, view);
          parent.add(view.object);
        }
        view.apply(frame, dt);
      }
      for (const [key, view] of views) {
        if (!shown.has(key)) drop(key, view);
      }
    },
    get size() {
      return views.size;
    },
    dispose() {
      for (const [key, view] of views) drop(key, view);
    },
  };
}
