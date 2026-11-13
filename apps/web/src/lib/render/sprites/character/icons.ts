/**
 * 머리 위 아이콘 6종 — 설계 §5.1. 끝남(7×7)만 빼고 높이 11, 외곽선 `O`.
 * 렌더러가 캐릭터 머리 위 가운데에 놓는다(너비는 아이콘마다 다름).
 */

import type { SpriteDef } from "../sprite.ts";
import { rowsSprite } from "../office/pixel-grid.ts";

export type Icon =
  "alert" | "check" | "cross" | "thought" | "hourglass" | "magnifier";

/** 노랑 동그라미 + 진갈 ! — 기다림. 막힘과 같은 11×11 배지, 가장 밝은 색(§5.1). */
const ALERT = rowsSprite([
  "...OOOOO...",
  ".OOJJJJJOO.",
  ".OJJJOJJJO.",
  "OJJJJOJJJJO",
  "OJJJJOJJJJO",
  "OJJJJOJJJJO",
  "OJJJJOJJJJO",
  "OJJJJJJJJJO",
  ".OJJJOJJJO.",
  ".OOJJJJJOO.",
  "...OOOOO...",
]);

/** 세이지 동그라미 + 크림 체크 — 끝남. 일부러 작고 차분하게(기다림·막힘보다 덜 보이게). */
const CHECK = rowsSprite([
  ".OOOOO.",
  "OGGGGGO",
  "OGGGGCO",
  "OCGGCGO",
  "OGCCGGO",
  "OGGGGGO",
  ".OOOOO.",
]);

/** 빨간 동그라미 + 흰 × — 막힘. */
const CROSS = rowsSprite([
  "...OOOOO...",
  ".OORRRRROO.",
  ".ORRRRRRRO.",
  "ORRPPRPPRRO",
  "ORRRPPPRRRO",
  "ORRRRPRRRRO",
  "ORRRPPPRRRO",
  "ORRPPRPPRRO",
  ".ORRRRRRRO.",
  ".OORRRRROO.",
  "...OOOOO...",
]);

/** 생각 구름(점 세 개) — 턱 괴기. */
const THOUGHT = rowsSprite([
  "...OO.OOO..",
  "..OPPOPPPO.",
  ".OPPPPPPPPO",
  "OPPPPPPPPPO",
  "OPTPPTPPTPO",
  "OPPPPPPPPPO",
  ".OPPPPPPPO.",
  "..OOOOOOO..",
  "...OOO.....",
  "...OPO.....",
  "...OOO.....",
]);

/** 모래시계 — 실행 기다림. */
const HOURGLASS = rowsSprite([
  "OOOOOOO",
  "OwwwwwO",
  "OOOOOOO",
  ".OPPPO.",
  ".OAAAO.",
  "..OAO..",
  ".OPAPO.",
  ".OAAAO.",
  "OOOOOOO",
  "OwwwwwO",
  "OOOOOOO",
]);

/** 돋보기 — 찾기. */
const MAGNIFIER = rowsSprite([
  "..OOOO.....",
  ".OPYYYO....",
  "OPYYYYYO...",
  "OYYYYYYO...",
  "OYYYYYYO...",
  ".OYYYYO....",
  "..OOOOWO...",
  "......OWO..",
  ".......OWO.",
  "........OWO",
  ".........O.",
]);

export const ICON_SPRITES: Readonly<Record<Icon, SpriteDef>> = {
  alert: ALERT,
  check: CHECK,
  cross: CROSS,
  thought: THOUGHT,
  hourglass: HOURGLASS,
  magnifier: MAGNIFIER,
};
