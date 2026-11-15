/**
 * 팀 팻말·구역 넘침 `+N`·팀 넘침 `+N팀` DOM — 설계 §3.5. 판 그림(팻말·`+N팀`)은
 * `office-placements.ts`가 캔버스에 이미 그린다. 이 모듈은 그 위에 얹는 글자만
 * `textContent`로 적는다(S5 — `innerHTML` 금지). 구역 4개 + 팀 전체 요소를
 * 한 번만 만들어 재사용하고, 바뀐 값만 DOM에 쓴다(`overlay-tag.ts`).
 */

import type { OfficeBoard } from "./team-seating.ts";
import {
  SIGN_SIZE,
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  ZONE_COUNT,
  ZONE_OVERFLOWS,
  ZONE_OVERFLOW_SIZE,
  ZONE_SIGNS,
} from "./office-layout.ts";
import type { Point, Size } from "./office-layout.ts";
import { WAITING_Z } from "./overlay-bubble.ts";
import type { Tag } from "./overlay-tag.ts";
import { makeTag, write } from "./overlay-tag.ts";
import styles from "./overlay.module.css";

export interface SignOverlay {
  update(board: OfficeBoard, scale: number): void;
  destroy(): void;
}

/**
 * 팻말 글 왼쪽 시작 x(논리 px, 판 왼쪽 위 기준) — `team-signs.ts`의 zone-sign 그림에서 왼쪽
 * 못 점이 x: 4~6에 있어(크림 안쪽은 x: 2~62), 그 바로 뒤(1px 틈)인 7에서 글이 시작한다.
 * 전역 제약의 "판 글자 최대 폭 (64 − 4) × 배율"은 못 점을 고려하지 않은 값이라 여기선 쓰지
 * 않는다 — 글자가 못 점·테두리 밖으로 나가지 않는 쪽을 우선한다.
 */
const SIGN_TEXT_START_X = 7;
/** 팻말 글 오른쪽 한계 x(논리 px) — 오른쪽 못 점(x: 58~60) 앞 1px 틈인 57까지. */
const SIGN_TEXT_END_X = 57;
/** 팻말 글 최대 폭(논리 px) — 왼쪽 못 점 뒤부터 오른쪽 못 점 앞까지. */
const SIGN_TEXT_WIDTH = SIGN_TEXT_END_X - SIGN_TEXT_START_X;
/** 팻말 글 세로 가운데(논리 px, 판 위 기준) — 판 10px 전체의 가운데이자 크림 안쪽(y: 2~8)의
 * 가운데(둘 다 5)라 테두리·못 점과 안 겹치게 한 번에 맞는다. */
const SIGN_TEXT_CENTER_Y = SIGN_SIZE.height / 2;
/** 팻말 글자는 기다림 말풍선(최대 `WAITING_Z`)보다 늘 위 — 안 그러면 아래 구역 리드가
 * 기다릴 때 그 말풍선이 위 구역 팻말을 덮는다. */
const SIGN_Z = String(WAITING_Z + 1);

function cls(name: string): string {
  return styles[name] ?? "";
}

const TAG_CLASS = cls("tag");
const SIGN_CLASS_BASE = `${TAG_CLASS} ${cls("oneLine")} ${cls("sign")}`.trim();
/** 배율 2부터는 말풍선 글자와 같은 12px(`.signLarge`가 font-size·line-height를 덮어씀). */
const SIGN_CLASS_LARGE = `${SIGN_CLASS_BASE} ${cls("signLarge")}`.trim();
const COUNT_CLASS = `${TAG_CLASS} ${cls("count")}`.trim();
const WAITING_CLASS = cls("waiting");

/** 작은 창(<2)은 8px, 그 밖엔 말풍선과 같은 12px(§3.7 작은 창 글자 규칙과는 별개 —
 * 팻말은 작은 창에서도 보여야 해서 숨기지 않고 크기만 바꾼다). */
function signClassName(scale: number): string {
  return scale >= 2 ? SIGN_CLASS_LARGE : SIGN_CLASS_BASE;
}

function countClass(waiting: boolean): string {
  return waiting ? `${COUNT_CLASS} ${WAITING_CLASS}` : COUNT_CLASS;
}

function safeScale(scale: number): number {
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** `+N`·`+N팀` 판 가운데(설계 §3.5) — `origin`·`size`(논리 px)로 만든 상자 가운데에
 * 요소를 둔다. */
function centeredTransform(origin: Point, size: Size, scale: number): string {
  const cx = origin.x * scale + (size.width * scale) / 2;
  const cy = origin.y * scale + (size.height * scale) / 2;
  return `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
}

/** 팻말 글 자리(설계 §3.5) — x는 왼쪽 못 점 뒤(`ZONE_SIGNS[z].x + 7`), y는 판 세로 가운데에
 * 자신의 세로 가운데를 맞춘다(`translate(…, -50%)`). */
function signTransform(origin: Point, scale: number): string {
  const x = (origin.x + SIGN_TEXT_START_X) * scale;
  const y = (origin.y + SIGN_TEXT_CENTER_Y) * scale;
  return `translate(${x}px, ${y}px) translate(0, -50%)`;
}

function countText(hidden: number, waiting: boolean, suffix: string): string {
  return `${waiting ? "!" : ""}+${hidden}${suffix}`;
}

export function createSignOverlay(container: HTMLElement): SignOverlay {
  const signs: Tag[] = [];
  const overflows: Tag[] = [];
  for (let z = 0; z < ZONE_COUNT; z += 1) {
    const sign = makeTag(container, String(z), "sign");
    sign.el.dataset.zone = String(z);
    signs.push(sign);
    const overflow = makeTag(container, String(z), "zone-overflow");
    overflow.el.dataset.zone = String(z);
    overflows.push(overflow);
  }
  const teamOverflow = makeTag(container, "team", "team-overflow");

  function writeZone(z: number, board: OfficeBoard, scale: number): void {
    const sign = signs[z];
    const overflow = overflows[z];
    const signOrigin = ZONE_SIGNS[z];
    const overflowOrigin = ZONE_OVERFLOWS[z];
    if (
      sign === undefined ||
      overflow === undefined ||
      signOrigin === undefined ||
      overflowOrigin === undefined
    ) {
      return;
    }
    const zone = board.zones[z] ?? null;
    const maxWidth = SIGN_TEXT_WIDTH * scale;
    write(sign, {
      text: zone?.name ?? "",
      transform: signTransform(signOrigin, scale),
      className: signClassName(scale),
      hidden: zone === null,
      zIndex: SIGN_Z,
      maxWidth,
    });
    const hidden = zone?.hidden ?? 0;
    write(overflow, {
      text: zone === null ? "" : countText(hidden, zone.hiddenWaiting, ""),
      transform: centeredTransform(overflowOrigin, ZONE_OVERFLOW_SIZE, scale),
      className: countClass(zone?.hiddenWaiting ?? false),
      hidden: zone === null || hidden === 0,
      zIndex: "",
      maxWidth: ZONE_OVERFLOW_SIZE.width * scale,
    });
  }

  return {
    update(board, scale) {
      const safe = safeScale(scale);
      for (let z = 0; z < ZONE_COUNT; z += 1) writeZone(z, board, safe);
      write(teamOverflow, {
        text: countText(board.hiddenTeams, board.hiddenTeamsWaiting, "팀"),
        transform: centeredTransform(TEAM_OVERFLOW, TEAM_OVERFLOW_SIZE, safe),
        className: countClass(board.hiddenTeamsWaiting),
        hidden: board.hiddenTeams === 0,
        zIndex: "",
        maxWidth: TEAM_OVERFLOW_SIZE.width * safe,
      });
    },
    destroy() {
      for (const tag of [...signs, ...overflows, teamOverflow]) tag.el.remove();
      signs.length = 0;
      overflows.length = 0;
    },
  };
}
