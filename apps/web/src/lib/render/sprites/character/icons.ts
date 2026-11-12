/**
 * 머리 위 아이콘 6종 — 설계 §5.1. 모두 높이 11, 외곽선 `O`.
 * 렌더러가 캐릭터 머리 위 가운데에 놓는다(너비는 아이콘마다 다름).
 */

import type { SpriteDef } from "../sprite.ts";
import { rowsSprite } from "../office/pixel-grid.ts";

export type Icon =
  "alert" | "check" | "cross" | "thought" | "hourglass" | "magnifier";

/** 주황 느낌표 — 기다림. */
const ALERT = rowsSprite([
  ".OOO.",
  "OCAAO",
  "OAAAO",
  "OAAAO",
  "OAAAO",
  ".OAO.",
  ".OAO.",
  "..O..",
  ".OOO.",
  "OAAAO",
  ".OOO.",
]);

/** 초록 동그라미 + 흰 체크 — 끝남. */
const CHECK = rowsSprite([
  "...OOOOO...",
  ".OOVVVVVOO.",
  ".OVVVVVVVO.",
  "OVVVVVVPPVO",
  "OVVVVVPPVVO",
  "OVPPVPPVVVO",
  "OVVPPPVVVVO",
  "OVVVPVVVVVO",
  ".OVVVVVVVO.",
  ".OOVVVVVOO.",
  "...OOOOO...",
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
