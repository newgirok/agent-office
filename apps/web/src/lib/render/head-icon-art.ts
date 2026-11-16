/**
 * 머리 위 아이콘 6종 그림 — DOM SVG(`overlay-icon.ts`)로 그린다. 역할 아이콘 8종은
 * `role-icon-art.ts`(250줄 제한으로 나눔, 색 표·`IconArt`는 여기). 줄 배열은 4단계
 * 픽셀아트(`sprites/character/icons.ts`·`role-icons.ts`)를 그대로 옮긴 것(새 그림 아님,
 * 에셋 대장의 그 줄). 글자 → 색은 `sprites/palette.ts`에서 이 그림들이 쓰는 글자만 옮겼다.
 * 상태색 글자(J 기다림·R 막힘·G 끝남)만 오버레이 CSS 상태색과 같게 — 말풍선 테두리·모니터
 * 화면과 같은 노랑·빨강·초록(전역 제약). 역할 아이콘은 상태색 글자를 쓰지 않는다.
 */

import type { Icon } from "./frame-kinds.ts";

export interface IconArt {
  readonly rows: readonly string[];
  readonly colors: Readonly<Record<string, string>>;
}

const PALETTE: Readonly<Record<string, string>> = {
  O: "#2b1d1a", // 외곽선(진갈색)
  W: "#6e4129", // 나무(어둡게)
  w: "#9c6337", // 나무
  C: "#f1e4c8", // 크림
  P: "#fbf6ea", // 종이
  D: "#d9c29b", // 모래
  Y: "#8fc6d8", // 하늘
  T: "#a8a39c", // 돌
  Z: "#5f6273", // 슬레이트
  X: "#3a3745", // 차콜
  E: "#4b9a90", // 틸
  A: "#ec9a3c", // 주황
  J: "#ffd23f", // 기다림 노랑
  R: "#c2413a", // 막힘 빨강(palette.ts 러스트 대신 상태색)
  G: "#4e7447", // 끝남 초록(palette.ts 세이지 대신 상태색)
};

/** 그림이 쓰는 글자만 골라 색 표로. */
export function colorsOf(letters: string): Readonly<Record<string, string>> {
  return Object.fromEntries(
    [...letters].flatMap((letter) => {
      const color = PALETTE[letter];
      return color === undefined ? [] : [[letter, color]];
    }),
  );
}

/** 노랑 동그라미 + 진갈 ! — 기다림. 막힘과 같은 11×11 배지, 가장 밝은 색(§5.1). */
const ALERT: IconArt = {
  rows: [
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
  ],
  colors: colorsOf("JO"),
};

/** 세이지 동그라미 + 크림 체크 — 끝남. 일부러 작고 차분하게(기다림·막힘보다 덜 보이게). */
const CHECK: IconArt = {
  rows: [
    ".OOOOO.",
    "OGGGGGO",
    "OGGGGCO",
    "OCGGCGO",
    "OGCCGGO",
    "OGGGGGO",
    ".OOOOO.",
  ],
  colors: colorsOf("CGO"),
};

/** 빨간 동그라미 + 흰 × — 막힘. */
const CROSS: IconArt = {
  rows: [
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
  ],
  colors: colorsOf("OPR"),
};

/** 생각 구름(점 세 개) — 턱 괴기. */
const THOUGHT: IconArt = {
  rows: [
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
  ],
  colors: colorsOf("OPT"),
};

/** 모래시계 — 실행 기다림. */
const HOURGLASS: IconArt = {
  rows: [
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
  ],
  colors: colorsOf("AOPw"),
};

/** 돋보기 — 찾기. */
const MAGNIFIER: IconArt = {
  rows: [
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
  ],
  colors: colorsOf("OPWY"),
};

export const HEAD_ICON_ART: Readonly<Record<Icon, IconArt>> = {
  alert: ALERT,
  check: CHECK,
  cross: CROSS,
  thought: THOUGHT,
  hourglass: HOURGLASS,
  magnifier: MAGNIFIER,
};
