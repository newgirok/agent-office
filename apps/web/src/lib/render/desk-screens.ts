/**
 * 책상 모니터 화면 — 책상마다 그 책상 주인(`deskId`가 그 책상이고 `monitor`가 있는 첫
 * 프레임)의 화면. 주인이 없거나 모르는 값이면 꺼짐(4단계 `screenOf` 규칙 그대로).
 * 렌더러를 모른다 — 3D 화면 색은 `render3d/monitor-screens.ts`.
 */

import type { CharacterFrame } from "./director.ts";
import { DESKS } from "./office-layout.ts";
import type { MonitorScreen } from "./sprites/office-sprites.ts";

const KNOWN: Readonly<Record<MonitorScreen, true>> = {
  off: true,
  on: true,
  text: true,
  progress: true,
  check: true,
  alert: true,
  error: true,
};

function isScreen(value: string): value is MonitorScreen {
  return Object.hasOwn(KNOWN, value);
}

export function deskScreens(
  frames: readonly CharacterFrame[],
): readonly MonitorScreen[] {
  return DESKS.map((desk) => {
    const owner = frames.find(
      (f) => f.deskId === desk.id && f.monitor !== null,
    );
    const screen = owner?.monitor ?? "off";
    return isScreen(screen) ? screen : "off";
  });
}
