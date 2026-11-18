/**
 * 90년대 사무실 소품·칸막이 도형(8단계 설계 §3) — 코드 도형 조각 목록(`retro-desks.ts`와
 * 같은 형식, three를 모른다). 파일 캐비닛(열린 책장 대신)·냉온수기·바퀴 달린 화이트보드,
 * 그리고 팀 구역 둘레 낮은 패브릭 칸막이(윗단 띠 = 팀 색 — `TEAM_TINT` 조각은 인스턴스마다
 * 그 구역 `TEAM_COLORS[zone].accent`로 칠한다). 칸막이는 길이 1월드 조각을 x로 늘여 놓는다.
 */

import type { BoxPart, Template } from "./retro-desks.ts";

/** 이 색 이름의 조각은 인스턴스 색(팀 색)으로 칠한다. */
export const TEAM_TINT = "team";

/** 설계 §3 팔레트(칸막이 패브릭 `#C9BFA8`, 캐비닛 `#6E7A80`, 냉온수기 `#4A6B8A`). */
export const PROP_COLORS = {
  fabric: "#c9bfa8",
  partitionBase: "#6d6a63",
  cabinet: "#6e7a80",
  cabinetLine: "#4f585d",
  handle: "#c9ccc6",
  coolerBody: "#d8d2c2", // CRT와 같은 아이보리
  coolerCap: "#bdb5a1",
  water: "#4a6b8a",
  slot: "#5b574e",
  boardMetal: "#9aa0a2",
  board: "#f2f2ee",
  ink: "#5d6670", // 판서 — 색은 팀·상태에만 쓰므로 회색
} as const;

const c = PROP_COLORS;

/** 칸막이 높이(월드) — 앉은 사람 허리쯤, 책상 윗면(0.92)보다 조금 높다. 북·서 둘레는 그
 * 안쪽(남동, 카메라 쪽) 사람·책상을 가리지 않고, 앞(남쪽) 칸막이는 옛 바닥 팻말(위끝 1.17)보다
 * 낮다(9단계). */
export const PARTITION_HEIGHT = 1.06;
const PANEL_BOTTOM = 0.08;
const TRIM = 0.08;

export const PARTITION: Template = {
  name: "partition",
  footprint: [1, 0.175],
  parts: [
    {
      name: "partition-base",
      color: c.partitionBase,
      size: [1, PANEL_BOTTOM, 0.175],
      at: [0, PANEL_BOTTOM / 2, 0],
    },
    {
      name: "partition-panel",
      color: c.fabric,
      size: [1, PARTITION_HEIGHT - PANEL_BOTTOM - TRIM, 0.1],
      at: [0, (PANEL_BOTTOM + PARTITION_HEIGHT - TRIM) / 2, 0],
    },
    {
      name: "partition-trim",
      color: TEAM_TINT,
      size: [1, TRIM, 0.13],
      at: [0, PARTITION_HEIGHT - TRIM / 2, 0],
    },
  ],
};

const DRAWERS = [0, 1, 2, 3] as const;
const DRAWER = 0.3;
const PLINTH = 0.08;

/** 4단 파일 캐비닛 — 서랍 줄눈·손잡이가 앞(+z). */
export const FILING_CABINET: Template = {
  name: "filing-cabinet",
  footprint: [0.9, 0.68],
  parts: [
    {
      name: "cabinet-body",
      color: c.cabinet,
      size: [0.9, 1.3, 0.6],
      at: [0, 0.65, 0],
    },
    ...DRAWERS.map((i): BoxPart => ({
      name: "drawer-seam",
      color: c.cabinetLine,
      size: [0.84, 0.018, 0.012],
      at: [0, PLINTH + i * DRAWER, 0.306],
    })),
    ...DRAWERS.map((i): BoxPart => ({
      name: "drawer-handle",
      color: c.handle,
      size: [0.24, 0.045, 0.035],
      at: [0, PLINTH + i * DRAWER + 0.2, 0.3175],
    })),
  ],
};

/** 냉온수기 — 아이보리 몸통 + 파란 물통, 앞(+z)에 꼭지·물받이. */
export const WATER_COOLER: Template = {
  name: "water-cooler",
  footprint: [0.46, 0.56],
  parts: [
    {
      name: "cooler-body",
      color: c.coolerBody,
      size: [0.46, 0.95, 0.44],
      at: [0, 0.475, 0],
    },
    {
      name: "cooler-cap",
      color: c.coolerCap,
      size: [0.4, 0.03, 0.38],
      at: [0, 0.965, 0],
    },
    {
      name: "cooler-alcove",
      color: c.slot,
      size: [0.3, 0.22, 0.02],
      at: [0, 0.62, 0.225],
    },
    {
      name: "cooler-tray",
      color: c.slot,
      size: [0.28, 0.03, 0.06],
      at: [0, 0.52, 0.24],
    },
    ...[-1, 1].map((s): BoxPart => ({
      name: "cooler-tap",
      color: c.handle,
      size: [0.05, 0.06, 0.04],
      at: [s * 0.07, 0.7, 0.23],
    })),
    {
      name: "water-neck",
      color: c.water,
      size: [0.14, 0.06, 0.14],
      at: [0, 1.01, 0],
      shape: "cylinder",
    },
    {
      name: "water-bottle",
      color: c.water,
      size: [0.38, 0.5, 0.38],
      at: [0, 1.29, 0],
      shape: "cylinder",
    },
  ],
};

const BOARD_Y = 1.12;

/** 바퀴 달린 화이트보드 — 판 앞(+z)에 회색 판서 줄 셋. */
export const WHITEBOARD: Template = {
  name: "whiteboard",
  footprint: [1.82, 0.4],
  parts: [
    ...[-1, 1].flatMap((s): BoxPart[] => [
      {
        name: "board-post",
        color: c.boardMetal,
        size: [0.05, 1.6, 0.05],
        at: [s * 0.88, 0.8, 0],
      },
      {
        name: "board-foot",
        color: c.boardMetal,
        size: [0.06, 0.04, 0.4],
        at: [s * 0.88, 0.02, 0],
      },
    ]),
    {
      name: "board-frame",
      color: c.boardMetal,
      size: [1.76, 1.0, 0.035],
      at: [0, BOARD_Y, 0],
    },
    {
      name: "board-face",
      color: c.board,
      size: [1.68, 0.92, 0.04],
      at: [0, BOARD_Y, 0.004],
    },
    {
      name: "board-tray",
      color: c.boardMetal,
      size: [1.4, 0.03, 0.08],
      at: [0, BOARD_Y - 0.5, 0.04],
    },
    ...(
      [
        [0.9, -0.2, 0.26],
        [0.6, -0.35, 0.12],
        [1.0, 0.1, -0.06],
      ] as const
    ).map(([width, x, y]): BoxPart => ({
      name: "board-ink",
      color: c.ink,
      size: [width, 0.025, 0.004],
      at: [x, BOARD_Y + y, 0.026],
    })),
  ],
};
