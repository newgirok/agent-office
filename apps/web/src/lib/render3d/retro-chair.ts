/**
 * 팀장 의자(8단계 설계 §3) — 코드 도형 조각 목록(`retro-desks.ts` 형식, three를 모른다).
 * 높은 등받이 + 머리 받침 + 좌판 + 팔걸이 + 기둥·십자 받침. 시제품의 "빈 갈색 기둥"(등받이만)
 * 과 달리 사람이 없을 때도 좌판·팔걸이가 보여 의자로 읽힌다. 좌판 윗면은 멤버 의자와 같은
 * 앉는 높이, 머리 받침 위끝은 앉은 머리 바로 아래(앞면 +z = 앉은 사람이 보는 쪽).
 */

import { DESK_SEAT_HEIGHT } from "../render/world-heights.ts";
import type { Template } from "./retro-desks.ts";

/** 진회색 — 멤버 의자(Kenney, `#4b4b4e`)보다 진해 실루엣이 갈린다. */
const CHAIR = "#3a3937";
const CHAIR_METAL = "#2a2a2c";

const SEAT_TOP = DESK_SEAT_HEIGHT;
const BACK_TOP = SEAT_TOP + 0.03 + 0.9;

export const LEAD_CHAIR: Template = {
  name: "lead-chair",
  footprint: [0.68, 0.72],
  parts: [
    {
      name: "seat",
      color: CHAIR,
      size: [0.56, 0.12, 0.54],
      at: [0, SEAT_TOP - 0.06, 0],
    },
    {
      name: "back",
      color: CHAIR,
      size: [0.54, 0.9, 0.12],
      at: [0, BACK_TOP - 0.45, -0.27],
    },
    {
      name: "headrest",
      color: CHAIR,
      size: [0.44, 0.2, 0.14],
      at: [0, BACK_TOP + 0.1, -0.28],
    },
    ...[-1, 1].map((s) => ({
      name: "arm-pad",
      color: CHAIR,
      size: [0.07, 0.05, 0.36] as const,
      at: [s * 0.3, SEAT_TOP + 0.2, 0.02] as const,
    })),
    ...[-1, 1].map((s) => ({
      name: "arm-post",
      color: CHAIR_METAL,
      size: [0.05, 0.18, 0.06] as const,
      at: [s * 0.3, SEAT_TOP + 0.085, -0.04] as const,
    })),
    {
      name: "column",
      color: CHAIR_METAL,
      size: [0.08, 0.6, 0.08],
      at: [0, 0.37, 0],
      shape: "cylinder",
    },
    {
      name: "base",
      color: CHAIR_METAL,
      size: [0.62, 0.05, 0.08],
      at: [0, 0.05, 0],
    },
    {
      name: "base",
      color: CHAIR_METAL,
      size: [0.08, 0.05, 0.62],
      at: [0, 0.05, 0],
    },
  ],
};
