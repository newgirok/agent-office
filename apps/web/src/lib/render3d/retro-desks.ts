/**
 * 90년대 책상 도형(8단계 설계 §3) — 코드 도형 조각 목록(새 에셋 아님). three를 모른다:
 * 조각은 앞면 +z 기준 로컬 월드 좌표(y는 바닥에서)이고, `retro-build.ts`가 같은 색 조각을
 * 합쳐 도형마다 `InstancedMesh`로 놓는다. 발자국(`footprint`, x·z)은 `prop-place.ts`의
 * `retro`가 막기·겹침 검사용으로 쓴다.
 * - 문짝 책상(아마존 이야기): 문짝 상판 + 4×4 각목 다리. 960에서 "문"으로 읽히게 과장 —
 *   상판 위로 돌출한 패널 두 칸(가운데 밝은 판 + 어두운 홈 테), 뒤 모서리 경첩 셋과 띠, 앞
 *   틀 손잡이 구멍. 실제 문처럼 아래 틀(북쪽 끝)이 넓다.
 * - 컴퓨터: 베이지 CRT(앞 베젤·유리·몸통·뒤 몸통) + 키보드 + 책상 밑 베이지 본체. CRT는
 *   문짝 아래 틀(북쪽 끝)에 놓는다 — 가운데 두면 카메라(남동)에서 CRT가 북쪽 패널을 덮어
 *   960에서 패널이 한 칸만 보였다. 상태 불빛은 카메라에 보이는 CRT 뒷면(6단계 규칙 그대로 —
 *   `monitor-screens.ts`).
 * 팀장 의자는 `retro-chair.ts`.
 */

import type { Point } from "../render/office-layout.ts";
import { DESK_TOP_HEIGHT, FURNITURE_SCALE } from "../render/world-heights.ts";

export type Vec3 = readonly [number, number, number];

/** 상자(또는 `cylinder` — 크기 x = 지름, y = 높이) 하나. */
export interface BoxPart {
  readonly name: string;
  readonly color: string;
  readonly size: Vec3;
  readonly at: Vec3;
  readonly shape?: "cylinder";
}

export interface Template {
  readonly name: string;
  /** 앞면 +z 기준 발자국 (x, z) 월드 크기 — 조각이 모두 이 안(가운데 기준)에 든다. */
  readonly footprint: readonly [number, number];
  readonly parts: readonly BoxPart[];
}

/** 설계 §3 팔레트(문짝 상판 `#C8A876`~`#D8B98A`, 각목 `#A8895E`, CRT 아이보리 `#D8D2C2`). */
export const DESK_COLORS = {
  stile: "#d8b98a", // 문짝 틀(상판)
  panel: "#c8a876", // 돌출 패널 테 — 틀보다 진해 960에서 두 칸이 갈린다
  field: "#dcc194", // 패널 가운데 밝은 판
  groove: "#6e5233", // 패널 둘레 홈
  leg: "#a8895e", // 각목 다리·경첩 쪽 띠
  hinge: "#9b978c",
  knobHole: "#3b2f22",
  ivory: "#d8d2c2",
  ivoryDark: "#bdb5a1",
  glass: "#2b3433",
  keyboard: "#cfc7b2",
  slot: "#5b574e",
} as const;

const W = 0.734 * FURNITURE_SCALE; // 문짝 긴 쪽(Kenney 책상 발자국 그대로)
const D = 0.392 * FURNITURE_SCALE;
const H = DESK_TOP_HEIGHT;
const RAISE = 0.05; // 패널 돌출(과장)
const SLAB = 0.06;
const SLAB_TOP = H - RAISE;
const STILE = 0.15; // 긴 변 틀
const BOTTOM_RAIL = 0.34; // 북쪽(−x) 끝 — CRT가 앉는다
const TOP_RAIL = 0.12; // 남쪽(+x) 끝
const LOCK_RAIL = 0.16; // 가운데 띠(손잡이 높이)
const PANEL_W = (W - BOTTOM_RAIL - TOP_RAIL - LOCK_RAIL) / 2;
const PANEL_D = D - 2 * STILE;
/** 패널 가운데 x — 북쪽 패널, 남쪽 패널. */
const PANEL_X = [
  -W / 2 + BOTTOM_RAIL + PANEL_W / 2,
  W / 2 - TOP_RAIL - PANEL_W / 2,
] as const;
const LOCK_X = -W / 2 + BOTTOM_RAIL + PANEL_W + LOCK_RAIL / 2;
const GROOVE = 0.06;
const FIELD_INSET = 0.08;
const LEG = 0.11;

const c = DESK_COLORS;

function legs(): BoxPart[] {
  const height = SLAB_TOP - SLAB;
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => ({
      name: "leg",
      color: c.leg,
      size: [LEG, height, LEG] as const,
      at: [sx * (W / 2 - 0.1), height / 2, sz * (D / 2 - 0.1)] as const,
    })),
  );
}

export const DOOR_DESK: Template = {
  name: "door-desk",
  footprint: [W, D],
  parts: [
    // 상판 뒤 끝은 0.012 들어가 경첩 쪽 띠·경첩이 뒷면 밖으로 보인다(면 겹침 없음).
    {
      name: "top",
      color: c.stile,
      size: [W, SLAB, D - 0.012],
      at: [0, SLAB_TOP - SLAB / 2, 0.006],
    },
    ...PANEL_X.map((x) => ({
      name: "panel",
      color: c.panel,
      size: [PANEL_W, RAISE, PANEL_D] as const,
      at: [x, SLAB_TOP + RAISE / 2, 0] as const,
    })),
    ...PANEL_X.map((x) => ({
      name: "panel-field",
      color: c.field,
      size: [
        PANEL_W - 2 * FIELD_INSET,
        0.008,
        PANEL_D - 2 * FIELD_INSET,
      ] as const,
      at: [x, H + 0.004, 0] as const,
    })),
    ...PANEL_X.map((x) => ({
      name: "groove",
      color: c.groove,
      size: [PANEL_W + 2 * GROOVE, 0.012, PANEL_D + 2 * GROOVE] as const,
      at: [x, SLAB_TOP + 0.006, 0] as const,
    })),
    ...legs(),
    // 경첩 쪽 띠 — 뒤(−z) 긴 변, 상판보다 살짝 솟는다.
    {
      name: "hinge-band",
      color: c.leg,
      size: [W, SLAB + 0.004, 0.04],
      at: [0, SLAB_TOP - SLAB / 2 + 0.002, -D / 2 + 0.024],
    },
    ...[-0.6, 0, 0.6].map((x) => ({
      name: "hinge",
      color: c.hinge,
      size: [0.1, 0.045, 0.012] as const,
      at: [x, SLAB_TOP - SLAB / 2, -D / 2 + 0.006] as const,
    })),
    // 손잡이 구멍 — 앞(+z) 틀, 가운데 띠 높이(경첩 반대 변).
    {
      name: "knob-hole",
      color: c.knobHole,
      size: [0.12, 0.016, 0.12],
      at: [LOCK_X, SLAB_TOP + 0.008, D / 2 - STILE / 2],
      shape: "cylinder",
    },
  ],
};

/** 컴퓨터 가운데 = 자리 + 이 값(논리 px) — 책상 가운데(같은 방향). CRT는 북쪽 끝(로컬
 * −x, 아래 틀 위)·2px 뒤(동쪽), 키보드는 사람 앞 조금 북쪽. */
export const COMPUTER_OFFSET: Point = { x: 12, y: 0 };
const CRT_X = -0.58;
const CRT_Z = -0.125;
const KEYBOARD_X = -0.2;
const CRT_BASE = H + 0.05;

/** 상태 불빛 평면(컴퓨터 로컬) — 뒤 몸통 뒷면(z −0.435)보다 0.004 뒤, −z(뒤)를 본다.
 * 넓이는 시제품(0.4 × 0.34)대로 — 노랑·빨강·초록이 960에서 갈린다. */
export const STATUS_LIGHT = {
  size: [0.4, 0.34] as const,
  at: [CRT_X, CRT_BASE + 0.16, CRT_Z - 0.31 - 0.004] as const,
};

export const COMPUTER: Template = {
  name: "computer",
  footprint: [1.72, 0.88],
  parts: [
    {
      name: "crt-foot",
      color: c.ivoryDark,
      size: [0.34, 0.05, 0.3],
      at: [CRT_X, H + 0.025, CRT_Z],
    },
    {
      name: "crt-bezel",
      color: c.ivory,
      size: [0.56, 0.52, 0.16],
      at: [CRT_X, CRT_BASE + 0.26, CRT_Z + 0.15],
    },
    {
      name: "crt-glass",
      color: c.glass,
      size: [0.46, 0.38, 0.012],
      at: [CRT_X, CRT_BASE + 0.29, CRT_Z + 0.236],
    },
    {
      name: "crt-body",
      color: c.ivory,
      size: [0.5, 0.46, 0.2],
      at: [CRT_X, CRT_BASE + 0.23, CRT_Z - 0.03],
    },
    {
      name: "crt-back",
      color: c.ivoryDark,
      size: [0.46, 0.4, 0.18],
      at: [CRT_X, STATUS_LIGHT.at[1], CRT_Z - 0.22],
    },
    {
      name: "keyboard",
      color: c.keyboard,
      size: [0.48, 0.035, 0.18],
      at: [KEYBOARD_X, H + 0.0175, CRT_Z + 0.375],
    },
    // 본체 — 책상 밑 남쪽(+x) 끝, 카메라 쪽으로 드라이브 칸.
    {
      name: "tower",
      color: c.ivory,
      size: [0.2, 0.5, 0.44],
      at: [0.56, 0.25, CRT_Z - 0.05],
    },
    {
      name: "tower-bay",
      color: c.slot,
      size: [0.14, 0.04, 0.012],
      at: [0.56, 0.4, CRT_Z - 0.276],
    },
    {
      name: "tower-bay",
      color: c.slot,
      size: [0.1, 0.016, 0.012],
      at: [0.56, 0.33, CRT_Z - 0.276],
    },
  ],
};
