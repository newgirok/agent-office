/**
 * 책상 모니터 — 화면이 그 자리 캐릭터 상태를 색으로 보인다(설계 §4·§5.1·§5.3).
 * 모든 화면은 같은 틀(12×12: 테두리·화면 8×5·받침)이고 화면 안만 다르다.
 *
 * - off: 꺼짐(어두움) — idle·빈 책상
 * - on: 켜짐(틸) — 생각·읽기·자리 비움
 * - text: 글자 줄 — edit
 * - progress: 진행 막대 — execute
 * - check: 초록 체크 — done
 * - alert: 노랑 바탕에 진갈 `!` — waiting
 * - error: 빨강 `×` — failed
 */

import type { SpriteDef } from "../sprite.ts";
import { rowsSprite } from "./pixel-grid.ts";

export type MonitorScreen =
  "off" | "on" | "text" | "progress" | "check" | "alert" | "error";

function monitor(screen: readonly string[]): SpriteDef {
  return rowsSprite([
    "OOOOOOOOOOOO",
    "OZZZZZZZZZZO",
    ...screen.map((row) => `OZ${row}ZO`),
    "OZZZZZZZZZZO",
    "OOOOOZZOOOOO",
    "....OTTO....",
    "...OTTTTO...",
    "...OOOOOO...",
  ]);
}

const SCREENS: Readonly<Record<MonitorScreen, readonly string[]>> = {
  off: ["XXXXXXXX", "XXXXXXZX", "XXXXXZXX", "XXXXXXXX", "XXXXXXXX"],
  on: ["EEEEEEEE", "EMMEEEEE", "EEEEEEEE", "EEEEEEEE", "EEEEEEEE"],
  text: ["EEEEEEEE", "EMMMMEEE", "EEEMMMME", "EMMMEEEE", "EEEEEEEE"],
  progress: ["EEEEEEEE", "EMMMEEEE", "PPPPPPPP", "PMMMMXXP", "PPPPPPPP"],
  check: ["GGGGGGGG", "GGGGGGPG", "GPGGGPGG", "GGPGPGGG", "GGGPGGGG"],
  alert: ["JJJOOJJJ", "JJJOOJJJ", "JJJOOJJJ", "JJJJJJJJ", "JJJOOJJJ"],
  error: ["RPRRRRPR", "RRPRRPRR", "RRRPPRRR", "RRPRRPRR", "RPRRRRPR"],
};

export const MONITOR_SCREENS: Readonly<Record<MonitorScreen, SpriteDef>> = {
  off: monitor(SCREENS.off),
  on: monitor(SCREENS.on),
  text: monitor(SCREENS.text),
  progress: monitor(SCREENS.progress),
  check: monitor(SCREENS.check),
  alert: monitor(SCREENS.alert),
  error: monitor(SCREENS.error),
};
