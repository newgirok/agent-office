/**
 * 역할 아이콘 8종 그림 — 이름표 왼쪽 칸에 DOM SVG로(`overlay-icon.ts`). 줄 배열은 4단계
 * `sprites/character/role-icons.ts`를 그대로 옮긴 것(새 그림 아님). 색이 아니라 모양으로
 * 구분하고, 상태색 글자(J·R·G·V)는 쓰지 않는다 — 기다림 노랑과 헷갈리지 않게.
 */

import type { RoleIcon } from "./frame-kinds.ts";
import { colorsOf, type IconArt } from "./head-icon-art.ts";

/** 리드 — 왕관(톱니 세 개 윗선), 크림 `C`·차콜 `X`. */
const CROWN: IconArt = {
  rows: [
    ".O.O.O.",
    "OXOXOXO",
    "OCCCCCO",
    "OCXCXCO",
    "OCCCCCO",
    "OOOOOOO",
    ".......",
  ],
  colors: colorsOf("COX"),
};

/** 구현 — 망치(T자): 넓은 금속 머리, 가는 나무 손잡이. */
const HAMMER: IconArt = {
  rows: [
    ".OOOOO.",
    ".OZZZO.",
    ".OZZZO.",
    "..OWO..",
    "..OWO..",
    "..OwO..",
    "..OOO..",
  ],
  colors: colorsOf("OWZw"),
};

/** 리뷰 — 안경(동그라미 두 개 + 가운데 다리). */
const GLASSES: IconArt = {
  rows: [
    "OOO.OOO",
    "OTO.OTO",
    "OTOOOTO",
    "OTO.OTO",
    "OOO.OOO",
    ".......",
    ".......",
  ],
  colors: colorsOf("OT"),
};

/** 보안 — 방패(아래가 뾰족함). */
const SHIELD: IconArt = {
  rows: [
    ".OOOOO.",
    "OZZZZZO",
    "OZEEEZO",
    "OZEEEZO",
    ".OZZZO.",
    "..OZO..",
    "...O...",
  ],
  colors: colorsOf("EOZ"),
};

/** 탐색 — 나침반(동그라미 + 대각선 바늘). */
const COMPASS: IconArt = {
  rows: [
    ".OOOOO.",
    "OTTTTXO",
    "OTTTXTO",
    "OTTXTTO",
    "OTXTTTO",
    "OXTTTTO",
    ".OOOOO.",
  ],
  colors: colorsOf("OTX"),
};

/** 설계 — 삼각자(직각삼각형, 빗변이 왼쪽 위에서 오른쪽 아래로). */
const SET_SQUARE: IconArt = {
  rows: [
    "O......",
    "OO.....",
    "ODO....",
    "ODDO...",
    "ODDDO..",
    "ODDDDO.",
    "OOOOOOO",
  ],
  colors: colorsOf("DO"),
};

/** 문서 — 펼친 책(가운데 접힌 네모). */
const BOOK: IconArt = {
  rows: [
    "OOOOOOO",
    "OPPOPPO",
    "OPPOPPO",
    "OPPOPPO",
    "OPPOPPO",
    "OPPOPPO",
    "OOOOOOO",
  ],
  colors: colorsOf("OP"),
};

/** 그 밖 — 빈 동그라미 하나(원래 이름 글자를 옆에 붙인다). */
const RING: IconArt = {
  rows: [
    ".OOOOO.",
    "OO...OO",
    "O.....O",
    "O.....O",
    "O.....O",
    "OO...OO",
    ".OOOOO.",
  ],
  colors: colorsOf("O"),
};

export const ROLE_ICON_ART: Readonly<Record<RoleIcon, IconArt>> = {
  crown: CROWN,
  hammer: HAMMER,
  glasses: GLASSES,
  shield: SHIELD,
  compass: COMPASS,
  "set-square": SET_SQUARE,
  book: BOOK,
  ring: RING,
};
