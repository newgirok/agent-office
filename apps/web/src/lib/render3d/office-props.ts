/**
 * 3D 가구 배치 — 4단계 2D 배치(설계 §3.4)를 Kenney 모델·코드 도형 목록으로. three를 모른다.
 * 좌표는 논리 px(바닥 평면, `worldOf`로 월드). 렌더러(`furniture.ts`)는 Kenney 모델을 `footprint`
 * 상자 안에 균등 배율(긴 쪽 기준)로 맞춰 `at` 가운데·`elevation`(월드) 높이에 놓는다.
 * 발자국 = GLB 바닥 크기 × 배율이라 가구는 모두 `FURNITURE_SCALE`, 벽은 조각 폭의 배율.
 * 8단계 90년대 가구(문짝 책상·CRT·팀장 의자·파일 캐비닛·냉온수기·화이트보드·칸막이)는 코드
 * 도형(`retro-build.ts`)이고 발자국은 조각 목록 크기다. 가구가 길(`WAYPOINTS`)·문·칸을 막지
 * 않는지는 `office-props.test.ts`·`retro-layout.test.ts`가 본다.
 * 키트에 없는 게시판·시계·우편함은 벽 코드 도형(`wall-boards.ts`).
 */

import {
  type Desk,
  DESKS,
  DOOR,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
  SIGN_SIZE,
  TILE,
  ZONE_SIGNS,
  ZONE_SLOTS,
  type Point,
} from "../render/office-layout.ts";
import { FURNITURE_SCALE, WALL_PIECE_WIDTH } from "../render/world-heights.ts";
import { PARTITION_SEGMENTS } from "./partition-layout.ts";
import {
  type Facing,
  type Footprint,
  place,
  type Prop,
  retro,
  rug,
  shift,
} from "./prop-place.ts";
import { COMPUTER_OFFSET } from "./retro-desks.ts";

export {
  type Facing,
  facingNormal,
  facingYaw,
  type Footprint,
  type Prop,
} from "./prop-place.ts";

/**
 * 앉은 사람이 보는 쪽 — 카메라(남동) 쪽인 동쪽이라 얼굴이 3/4 정면으로 보인다. 책상·컴퓨터는
 * 자리 동쪽, CRT 화면은 사람(서쪽)을 보고 뒷면이 카메라 쪽(상태색 불빛).
 */
export const SEATED_FACING: Facing = "east";

/** 리드 곁책상(ㄱ자의 짧은 쪽) 가운데 = 리드 자리 + 이 값 — 앞면이 남쪽(의자 쪽), 동쪽 끝이
 * 본 책상 동쪽 끝(+ 19.5)과 맞고, 본 책상 북쪽 끝(− 14.1)에 0.1 띄고 붙는다. 리드 북쪽(카메라
 * 반대쪽)이라 리드 얼굴·CRT를 가리지 않는다. */
const LEAD_SIDE_DESK: Point = { x: 5.4, y: -21.7 };

/** 자리 + 문짝 책상 + 컴퓨터 — 책상 앞면·CRT 화면·키보드는 사람(서쪽)을 본다. 책상 동쪽
 * 끝 = 자리 + 19.5. 리드(머리 자리)는 문짝 책상 둘을 ㄱ자로 붙인 팀장 책상 + 높은 등받이
 * 팀장 의자, 멤버는 Kenney 책상 의자. */
export function deskSet(desk: Desk): Prop[] {
  const { seat } = desk;
  return [
    desk.head
      ? retro("lead-chair", seat, SEATED_FACING, { blocks: false })
      : place("chair-desk", seat, SEATED_FACING, { blocks: false }),
    retro("door-desk", shift(seat, 12), "west"),
    ...(desk.head
      ? [
          retro(
            "door-desk",
            shift(seat, LEAD_SIDE_DESK.x, LEAD_SIDE_DESK.y),
            "south",
          ),
        ]
      : []),
    retro(
      "computer",
      shift(seat, COMPUTER_OFFSET.x, COMPUTER_OFFSET.y),
      "west",
      { blocks: false },
    ),
  ];
}

const WALL_SCALE = WALL_PIECE_WIDTH / TILE;
/** 벽 조각 가운데가 벽 선(z = 0·x = 0)에서 떨어진 거리(px) — 창·문틀 두께까지 방 안에. */
const WALL_INSET = 1.4;
/** 벽 안쪽 면(월드) — 조각 GLB의 z = 0 면은 상자 가운데보다 0.025 앞. 판은 여기 붙는다. */
export const WALL_FACE = WALL_INSET / TILE + 0.025 * WALL_SCALE;
/** 창 조각 — 4단계 창(x 100·154·236·284, 폭 32)에 가장 가까운 조각. 10번(300~330)은 `+N팀` 판. */
const WINDOW_PIECES: ReadonlySet<number> = new Set([3, 5, 8, 9]);

function northWall(): Prop[] {
  return Array.from({ length: OFFICE_WIDTH / WALL_PIECE_WIDTH }, (_, i) => {
    const x0 = i * WALL_PIECE_WIDTH;
    const door = x0 <= DOOR.x && DOOR.x < x0 + WALL_PIECE_WIDTH;
    const model = door
      ? "wall-doorway"
      : WINDOW_PIECES.has(i)
        ? "wall-window"
        : "wall";
    const at = { x: x0 + WALL_PIECE_WIDTH / 2, y: WALL_INSET };
    return place(model, at, "south", { scale: WALL_SCALE });
  });
}

/** 서쪽 벽 — 마지막 조각은 남쪽 끝에 맞춰 앞 조각과 겹친다(같은 민벽이라 티 나지 않음). */
function westWall(): Prop[] {
  const count = Math.ceil(OFFICE_HEIGHT / WALL_PIECE_WIDTH);
  return Array.from({ length: count }, (_, i) => {
    const z0 = Math.min(i * WALL_PIECE_WIDTH, OFFICE_HEIGHT - WALL_PIECE_WIDTH);
    const at = { x: WALL_INSET, y: z0 + WALL_PIECE_WIDTH / 2 };
    return place("wall", at, "east", { scale: WALL_SCALE });
  });
}

/** 북서 자료실(닫힌 책장 + 파일 캐비닛 둘 — 열린 책장 대신)·서쪽 파쇄기와 서류 상자. */
function westSide(): Prop[] {
  return [
    place("bookcase-closed-wide", { x: 18, y: 7.5 }, "south"),
    retro("filing-cabinet", { x: 41.5, y: 8 }, "south"),
    retro("filing-cabinet", { x: 57.5, y: 8 }, "south"),
    // 파쇄기 — 키트에 가장 가까운 것은 금속 휴지통.
    place("trashcan", { x: 12, y: ZONE_SLOTS.shredder[0]?.y ?? 122 }, "east"),
    place("cardboard-box-closed", { x: 12, y: 148 }, "east"),
    place("cardboard-box-open", { x: 27, y: 150 }, "south"),
    place("cardboard-box-closed", { x: 14, y: 262 }, "east"),
  ];
}

/** 회의실 — 바퀴 달린 화이트보드는 테이블 서쪽에서 동쪽(테이블·카메라)을 본다. 위 복도
 * (y 66)·회의 앞 줄(y 108)에서 몸 반폭 이상, 오른쪽 세로 통로(x 350)에서 26.8. */
function meetingRoom(): Prop[] {
  const center = { x: 416, y: 90 };
  return [
    rug("rug-rectangle", center, 80),
    place("table", center, "south"),
    retro("whiteboard", { x: 380, y: 87 }, "east"),
    ...ZONE_SLOTS.meeting.map((slot) =>
      place("chair-cushion", slot, slot.y < center.y ? "south" : "north", {
        blocks: false,
      }),
    ),
  ];
}

/** 휴게 — 소파는 소파 칸이 앉는 면, 카운터는 카운터 칸 남쪽(쉼 줄 y 190을 막지 않게). */
function lounge(): Prop[] {
  const sofa = REST_SLOTS.filter((slot) => slot.seat === "sofa");
  const counter = REST_SLOTS.filter((slot) => slot.seat === "counter");
  const sofaX = sofa.reduce((sum, s) => sum + s.point.x, 0) / sofa.length;
  return [
    rug("rug-round", { x: sofaX, y: 188 }, 64),
    place("lounge-sofa", { x: sofaX, y: 164 }, "south", { blocks: false }),
    place("table-coffee", { x: sofaX, y: 210 }, "south"),
    ...counter.map((slot) =>
      place("kitchen-bar", shift(slot.point, 0, 9), "north"),
    ),
    place("kitchen-coffee-machine", { x: 452, y: 199 }, "north", {
      elevation: 0.42 * FURNITURE_SCALE, // 카운터(GLB 높이 0.42) 위
      blocks: false,
    }),
  ];
}

/** 문 동쪽 구석 골판지 상자 더미(이사 온 닷컴 사무실), 휴게 옆 냉온수기. */
function corners(): Prop[] {
  return [
    place("cardboard-box-open", { x: 452, y: 20 }, "south"),
    place("cardboard-box-closed", { x: 468, y: 26 }, "west"),
    retro("water-cooler", { x: 470, y: 140 }, "south"),
  ];
}

export const PROPS: readonly Prop[] = [
  ...northWall(),
  ...westWall(),
  rug("rug-rectangle", { x: DOOR.x, y: 12 }, 24),
  ...westSide(),
  ...DESKS.flatMap((desk) => deskSet(desk)),
  ...PARTITION_SEGMENTS.map((s) =>
    retro("partition", s.at, s.facing, { length: s.length }),
  ),
  ...meetingRoom(),
  ...lounge(),
  ...corners(),
  place("potted-plant", { x: 48, y: 274 }, "south"),
  place("potted-plant", { x: 368, y: 274 }, "south"),
  place("potted-plant", { x: 460, y: 274 }, "south"),
];

/** 구역 팻말 판 발자국 — 판은 얇다(기둥 받침까지 3px). */
const SIGN_DEPTH = 3;

export const SIGN_FOOTPRINTS: readonly {
  readonly at: Point;
  readonly footprint: Footprint;
}[] = ZONE_SIGNS.map((sign) => ({
  at: shift(sign, SIGN_SIZE.width / 2, SIGN_SIZE.height / 2),
  footprint: { width: SIGN_SIZE.width, depth: SIGN_DEPTH },
}));
