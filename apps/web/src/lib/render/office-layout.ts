/**
 * 사무실 배치 좌표 — 설계 §3.4. 길 그래프는 `office-paths.ts`, 3D 가구
 * 배치는 `render3d/office-props.ts`에 있다. 이 파일은 크기·자리·칸·팻말 좌표만
 * 담는다.
 *
 * 논리 크기 480×288(16px 타일 30×18). 팀 구역 4개(Z0~Z3)가 2×2로 놓이고,
 * 구역마다 책상 2줄×3(머리 자리 1 + 멤버 5) = 24자리. 오른쪽에 문·회의실·
 * 휴게 공간.
 */

export const OFFICE_WIDTH = 480;
export const OFFICE_HEIGHT = 288;
export const TILE = 16;
export const ZONE_COUNT = 4;
export const SEATS_PER_ZONE = 6;

/** 논리 px. 캐릭터 자리는 발 위치. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** 팀 구역 원점(첫 책상 왼쪽 위) — Z0~Z3, 112×69. */
export const ZONE_ORIGINS: readonly Point[] = [
  { x: 84, y: 84 },
  { x: 224, y: 84 },
  { x: 84, y: 188 },
  { x: 224, y: 188 },
];

/** `seat`은 앉은 캐릭터의 발 기준점, `monitor`는 모니터 그림(12×12)의 왼쪽 위.
 * `head`는 구역 머리 자리(리드)인지. */
export interface Desk {
  readonly id: number;
  readonly seat: Point;
  readonly monitor: Point;
  readonly zone: number;
  readonly head: boolean;
}

function buildDesks(): Desk[] {
  const desks: Desk[] = [];
  ZONE_ORIGINS.forEach((zoneOrigin, zone) => {
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const origin = { x: zoneOrigin.x + 40 * c, y: zoneOrigin.y + 52 * r };
        desks.push({
          id: zone * 6 + r * 3 + c,
          seat: { x: origin.x + 20, y: origin.y + 7 },
          monitor: { x: origin.x + 2, y: origin.y - 5 },
          zone,
          head: r === 0 && c === 0,
        });
      }
    }
  });
  return desks;
}

/** 책상 24개 — `id = zone × 6 + r × 3 + c`. 머리 자리(리드) = (r, c) = (0, 0). */
export const DESKS: readonly Desk[] = buildDesks();

/** 팻말(구역 원점 + (8, 71)) — 64×10, 프로젝트 이름 DOM 글자가 위에 올라간다. */
export const ZONE_SIGNS: readonly Point[] = ZONE_ORIGINS.map((origin) => ({
  x: origin.x + 8,
  y: origin.y + 71,
}));

/** 구역 넘침 `+N`(구역 원점 + (84, 71)) — 24×10 칸, 그림 없이 DOM 글자만. */
export const ZONE_OVERFLOWS: readonly Point[] = ZONE_ORIGINS.map((origin) => ({
  x: origin.x + 84,
  y: origin.y + 71,
}));

/** 팀 넘침 `+N팀` 판 — 벽, 문 바로 왼쪽. */
export const TEAM_OVERFLOW: Point = { x: 316, y: 10 };

export const SIGN_SIZE: Size = { width: 64, height: 10 };
export const ZONE_OVERFLOW_SIZE: Size = { width: 24, height: 10 };
export const TEAM_OVERFLOW_SIZE: Size = { width: 22, height: 12 };

export type ZoneName =
  "library" | "window" | "shredder" | "mailbox" | "meeting";

const WALK_TOP = 66; // Z0·Z1 앞 가로 복도
const WALK_MIDDLE = 122; // Z0·Z1 책상 두 줄 사이 가로 복도
const AT_WALL = 46; // 창가·우편함 앞에 서는 줄
const MEETING_BACK = 72;
const MEETING_FRONT = 108;

/** 책상 밖 활동 구역(자료실 등)의 서는 칸. */
export const ZONE_SLOTS: Readonly<Record<ZoneName, readonly Point[]>> = {
  library: [
    { x: 17, y: WALK_TOP },
    { x: 33, y: WALK_TOP },
    { x: 49, y: WALK_TOP },
  ],
  window: [
    { x: 116, y: AT_WALL },
    { x: 170, y: AT_WALL },
    { x: 252, y: AT_WALL },
    { x: 300, y: AT_WALL },
  ],
  shredder: [
    { x: 30, y: WALK_MIDDLE },
    { x: 44, y: WALK_MIDDLE },
    { x: 58, y: WALK_MIDDLE },
  ],
  mailbox: [
    { x: 198, y: AT_WALL },
    { x: 210, y: AT_WALL },
    { x: 222, y: AT_WALL },
  ],
  meeting: [
    { x: 404, y: MEETING_BACK },
    { x: 428, y: MEETING_BACK },
    { x: 404, y: MEETING_FRONT },
    { x: 428, y: MEETING_FRONT },
  ],
};

/** 휴게(쉼 전용) 칸 4개 — 소파 2 + 카운터 2. */
export interface RestSlot {
  readonly point: Point;
  readonly seat: "sofa" | "counter";
}

export const REST_SLOTS: readonly RestSlot[] = [
  { point: { x: 396, y: 170 }, seat: "sofa" },
  { point: { x: 416, y: 170 }, seat: "sofa" },
  { point: { x: 436, y: 190 }, seat: "counter" },
  { point: { x: 452, y: 190 }, seat: "counter" },
];

/** 문 바로 앞 바닥 — 등장·퇴장 지점. */
export const DOOR: Point = { x: 350, y: 40 };
