/**
 * 오버레이 기준점 — 3D 위치(머리 위·발·팻말 판·벽 판)를 사무실 영역 CSS px로 투영한다
 * (설계 §5.4). 모두 정수로 반올림해 가만히 있는 캐릭터는 매 틱 같은 값 → DOM 쓰기 0.
 * 렌더러(three)를 모른다 — 판 자리·높이는 `office-layout.ts`·`world-heights.ts` 값이고,
 * `render3d/signs.ts`가 같은 값으로 판을 세운다.
 */

import type { CharacterFrame } from "./director.ts";
import { isSeatedPose } from "./frame-kinds.ts";
import {
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  SIGN_SIZE,
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  TILE,
  ZONE_OVERFLOWS,
  ZONE_OVERFLOW_SIZE,
  ZONE_SIGNS,
  type Point,
} from "./office-layout.ts";
import {
  fitView,
  worldOf,
  type ScreenPoint,
  type ViewFit,
} from "./view-fit.ts";
import {
  DESK_SEAT_HEIGHT,
  HEAD_HEIGHT_SEATED,
  HEAD_HEIGHT_STANDING,
  SIGN_PLATE_HEIGHT,
  SOFA_SEAT_HEIGHT,
  TEAM_PLAQUE_HEIGHT,
} from "./world-heights.ts";

function project(fit: ViewFit, p: Point, height: number): ScreenPoint {
  const at = fit.project(worldOf(p, height));
  return { x: Math.round(at.x), y: Math.round(at.y) };
}

/** 소파 머리 — 앉은 클립은 몸 기준점을 좌판에 두므로 책상 의자와의 좌판 차만큼 낮다. */
const HEAD_HEIGHT_SOFA =
  SOFA_SEAT_HEIGHT + (HEAD_HEIGHT_SEATED - DESK_SEAT_HEIGHT);

function headHeight(f: CharacterFrame): number {
  if (f.pose === "sofa-rest") return HEAD_HEIGHT_SOFA;
  return isSeatedPose(f.pose) ? HEAD_HEIGHT_SEATED : HEAD_HEIGHT_STANDING;
}

/** 머리 위 점 — 머리 위 아이콘 아래끝·말풍선 기준. */
export function headPoint(f: CharacterFrame, fit: ViewFit): ScreenPoint {
  return project(fit, f, headHeight(f));
}

/** 발 점(바닥) — 이름표·역할 아이콘 기준. */
export function footPoint(f: CharacterFrame, fit: ViewFit): ScreenPoint {
  return project(fit, f, 0);
}

/**
 * 팻말 판의 글 칸(논리 px, 판 왼쪽 끝 기준) — 3D 판(`signs.ts`)은 `SIGN_SIZE.width` 폭에
 * 나무 테두리가 약 1px(0.07)이라, 테두리 안쪽에서 2px씩 띄운 4~60.
 */
const SIGN_TEXT_START_X = 4;
const SIGN_TEXT_END_X = SIGN_SIZE.width - 4;

/**
 * 판은 남쪽(+z)을 보고 서 있어 판의 가로(월드 x)가 화면에서 오른쪽 아래로 기운다. 글을
 * 판 면에 붙이려면 같은 기울기로 `skewY` — 세로(월드 y)는 화면에서도 똑바로 서므로
 * skewY 하나로 판 면과 같아진다. 카메라 방향이 고정이라 창 크기와 상관없는 값.
 */
const PLATE_AXIS = (() => {
  // 아무 창 크기나 — 기울기·가로 비율은 배율과 상관없다.
  const fit = fitView(OFFICE_WIDTH, OFFICE_HEIGHT);
  const a = fit.project(worldOf({ x: 0, y: 0 }));
  const b = fit.project(worldOf({ x: TILE, y: 0 }));
  return {
    /** 판 가로 1월드가 화면 가로로 몇 월드인지(cos 45°). */
    run: (b.x - a.x) / fit.pxPerUnit,
    degrees: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
})();

/** 팻말·`+N팀` 글을 판 면에 붙이는 CSS 변환. */
export const PLATE_SKEW = `skewY(${PLATE_AXIS.degrees.toFixed(2)}deg)`;

/** 팻말 글 최대 폭(× `logicalScale` = CSS px) — 판 글 칸이 화면에서 차지하는 가로 길이. */
export const SIGN_TEXT_WIDTH =
  (SIGN_TEXT_END_X - SIGN_TEXT_START_X) * PLATE_AXIS.run;

/** 팻말 판의 글 시작점 — 글 칸 왼쪽 끝, 판 세로 가운데 높이. 모르는 구역은 null. */
export function signPoint(zone: number, fit: ViewFit): ScreenPoint | null {
  const sign = ZONE_SIGNS[zone];
  if (sign === undefined) return null;
  const at = {
    x: sign.x + SIGN_TEXT_START_X,
    y: sign.y + SIGN_SIZE.height / 2,
  };
  return project(fit, at, SIGN_PLATE_HEIGHT);
}

/** 구역 넘침 `+N` 칸 가운데 — 팻말 판과 같은 높이. 모르는 구역은 null. */
export function zoneOverflowPoint(
  zone: number,
  fit: ViewFit,
): ScreenPoint | null {
  const origin = ZONE_OVERFLOWS[zone];
  if (origin === undefined) return null;
  const at = {
    x: origin.x + ZONE_OVERFLOW_SIZE.width / 2,
    y: origin.y + ZONE_OVERFLOW_SIZE.height / 2,
  };
  return project(fit, at, SIGN_PLATE_HEIGHT);
}

/**
 * `+N팀` 판 앞면(월드 z) — `render3d/signs.ts`가 벽 안쪽 면(`WALL_FACE` 약 0.134)에서 0.03
 * 띄워 두께 0.07 판을 건다(앞면 약 0.2). 벽 선(z 0)에 두면 큰 창에서 글이 판 위쪽으로
 * 몇 px 치우친다(스크린숏).
 */
const TEAM_PLAQUE_FACE_Z = 0.2;

/** `+N팀` 판 가운데 — 북쪽 벽 판 앞면, 판 높이. */
export function teamOverflowPoint(fit: ViewFit): ScreenPoint {
  const at = {
    x: TEAM_OVERFLOW.x + TEAM_OVERFLOW_SIZE.width / 2,
    y: TEAM_PLAQUE_FACE_Z * TILE,
  };
  return project(fit, at, TEAM_PLAQUE_HEIGHT);
}
