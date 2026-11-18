/**
 * 캐릭터 묶음 — 보이는(`visible`) 프레임만 key별 3D 캐릭터를 둔다. 처음 보는 key만 만들고,
 * 없어지거나 숨은 key는 parent에서 빼 놓는다. 그래서 숨은 팀이 많아도 3D 객체·믹서는 보이는
 * 수만큼이다(Review Focus 3). 같은 key라도 역할(`roleIcon`)이 바뀌면 view를 새로 만든다 —
 * 역할 모자(`role-hats.ts`)는 view를 만들 때 바인드 포즈에서 자리를 재므로, 역할이 나중에
 * 정해지면(서버가 `agentType`을 늦게 채움) 새 view가 새 모자를 쓴다(최종 리뷰 M2). 드문
 * 일이라 그 순간 클립이 처음부터 다시 도는 것만 감수한다.
 */

import type { Object3D } from "three";
import type { CharacterFrame } from "../render/director.ts";
import type { RoleIcon } from "../render/frame-kinds.ts";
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
  // view를 만들 때의 역할 — 바뀌면 다시 만든다.
  const roles = new Map<string, RoleIcon>();

  function drop(key: string, view: CharacterView): void {
    parent.remove(view.object);
    view.dispose();
    views.delete(key);
    roles.delete(key);
  }

  return {
    sync(frames, dt) {
      const shown = new Set<string>();
      for (const frame of frames) {
        if (!frame.visible || shown.has(frame.key)) continue;
        shown.add(frame.key);
        let view = views.get(frame.key);
        if (view !== undefined && roles.get(frame.key) !== frame.roleIcon) {
          drop(frame.key, view);
          view = undefined;
        }
        if (view === undefined) {
          view = make(frame);
          views.set(frame.key, view);
          roles.set(frame.key, frame.roleIcon);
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
