/**
 * 사무실 배치 좌표 — 설계 §3.4. 길 그래프는 `office-paths.ts`, 3D 가구
 * 배치는 `render3d/office-props.ts`에 있다. 이 파일은 크기·자리·칸·명판 좌표만
 * 담는다.
 *
 * 논리 크기 480×288(16px 타일 30×18). 팀 구역 4개(Z0~Z3)가 2×2로 놓이고,
 * 구역마다 쐐기형 섬(설계 §3.6) — 리드(머리 자리) 1이 서쪽 끝 가운데, 그 앞(동쪽)에
 * 멤버 열 2자리·3자리(열 안은 책상을 옆으로 붙인 벤치) = 24자리. 모두 동쪽(카메라 쪽)을
 * 본다. 오른쪽에 문·회의실·휴게 공간.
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

/**
 * 구역 안 자리(구역 원점 기준, 논리 px) — 순서가 자리 번호(0 = 머리). 가구 발자국(가구 배율
 * 2.4)으로 쟀다: 책상은 자리 동쪽 + 4.5 ~ + 19.5, 세로 28.2라 벤치 간격 28(책상이 0.2 겹쳐
 * 붙음 — 바닥 발자국 겹침 검사는 1 줄여 본다). 자리는 정수 — 감독 프레임(`director.ts`)이
 * 위치를 정수로 반올림해 내보내 자리와 같아야 앉는다. 열 사이 46 — 앞 열 책상 끝과 뒤 열
 * 의자 사이 걷는 줄(자리 − 14)이 책상에서 12.5 떨어진다. 가장 위·아래 책상이 위 복도
 * (y 66)·구역 사이 복도(y 170)에서 6.9 떨어지게 리드 줄을 원점 + 31에 둔다. 동쪽 끝 책상
 * (+ 115.5)에서 세로 통로(+ 126)까지 10.5.
 */
const BENCH = 28;
const LEAD_ROW = 31;
const ZONE_SEATS: readonly Point[] = [
  { x: 4, y: LEAD_ROW }, // 머리(리드)
  { x: 50, y: LEAD_ROW - BENCH / 2 }, // 가까운 열 — 리드 줄 위·아래
  { x: 50, y: LEAD_ROW + BENCH / 2 },
  { x: 96, y: LEAD_ROW }, // 먼 열 — 가운데·위·아래
  { x: 96, y: LEAD_ROW - BENCH },
  { x: 96, y: LEAD_ROW + BENCH },
];

function buildDesks(): Desk[] {
  return ZONE_ORIGINS.flatMap((zoneOrigin, zone) =>
    ZONE_SEATS.map((offset, i) => {
      const seat = { x: zoneOrigin.x + offset.x, y: zoneOrigin.y + offset.y };
      return {
        id: zone * SEATS_PER_ZONE + i,
        seat,
        monitor: { x: seat.x - 18, y: seat.y - 12 },
        zone,
        head: i === 0,
      };
    }),
  );
}

/** 책상 24개 — `id = zone × 6 + 구역 안 순서`. 머리 자리(리드) = 순서 0, 멤버는 1~5(가까운
 * 열 위·아래 → 먼 열 가운데·위·아래 — 먼저 온 멤버가 리드 가까이 앉는다). */
export const DESKS: readonly Desk[] = buildDesks();

/**
 * 명판 자리 = 구역 앞(카메라 쪽) 칸막이 가운데(구역 원점 + (55.5, 76)) — 9단계. x는 책상 묶음
 * 가운데(리드 곁책상 서쪽 끝 − 4.7 ~ 먼 열 책상 동쪽 끝 + 115.5), y는 먼 열 아래 책상 바로 앞
 * (남쪽) — 옛 바닥 팻말 발자국 가운데 그대로라 길·통로는 옛 팻말과 같다. 그 칸막이 앞면에
 * 각인 명판을 붙인다(`render3d/sign-boards.ts`).
 */
export const ZONE_SIGNS: readonly Point[] = ZONE_ORIGINS.map((origin) => ({
  x: origin.x + 55.5,
  y: origin.y + 76,
}));

/** 팀 넘침 `+N팀` 판 — 북쪽 벽 조각 10번(300~330) 안, 문 조각 바로 왼쪽. */
export const TEAM_OVERFLOW: Point = { x: 301, y: 10 };

/**
 * 명판 앞면(폭 × 세로 높이, 논리 px — `/ TILE`로 월드) — 앞 칸막이 96 가운데에 폭 84, 세로
 * 12.5(월드 약 0.78). 실물보다 크게 — 960×608 앱 1배에서 대문자 높이 ≥ 7 CSS px(9단계 설계 §2).
 * `+N팀` 판도 같은 단위(세로 높이).
 */
export const SIGN_SIZE: Size = { width: 84, height: 12.5 };
export const TEAM_OVERFLOW_SIZE: Size = { width: 28, height: 14 };

export type ZoneName =
  "library" | "window" | "shredder" | "mailbox" | "meeting";

const WALK_TOP = 66; // Z0·Z1 앞 가로 복도
const WALK_MIDDLE = 122; // 파쇄기 앞 줄 — 서쪽 세로 통로(x 64)에 붙는다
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
