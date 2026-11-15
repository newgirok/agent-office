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
import type { Tag } from "./overlay-tag.ts";
import { makeTag, write } from "./overlay-tag.ts";
import { avoidTitlebarOverlay, type Rect } from "./overlay-titlebar.ts";
import styles from "./overlay.module.css";

export interface SignOverlay {
  update(board: OfficeBoard, scale: number): void;
  setForbidden(rect: Rect | null): void;
  destroy(): void;
}

/** 팻말 글 왼쪽 안쪽 여백(논리 px) — 판 64px 안에 좌우 2px씩 남긴다(설계 §3.5). */
const SIGN_INSET = 2;
/** 팻말 글 최대 폭(논리 px) — 판 64px에서 안쪽 여백 4px(좌우 2px씩)을 뺀 값. */
const SIGN_TEXT_WIDTH = SIGN_SIZE.width - 4;

function cls(name: string): string {
  return styles[name] ?? "";
}

const TAG_CLASS = cls("tag");
const SIGN_CLASS = `${TAG_CLASS} ${cls("oneLine")} ${cls("sign")}`.trim();
const COUNT_CLASS = `${TAG_CLASS} ${cls("count")}`.trim();
const WAITING_CLASS = cls("waiting");

function countClass(waiting: boolean): string {
  return waiting ? `${COUNT_CLASS} ${WAITING_CLASS}` : COUNT_CLASS;
}

function safeScale(scale: number): number {
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** `+N`·`+N팀` 판 가운데(설계 §3.5) — `origin`·`size`(논리 px)로 상자를 만들어
 * 창 버튼 띠를 피한 뒤, 그 상자 가운데에 요소를 둔다. */
function centeredTransform(
  origin: Point,
  size: Size,
  scale: number,
  forbidden: Rect | null,
): string {
  const box: Rect = {
    x: origin.x * scale,
    y: origin.y * scale,
    width: size.width * scale,
    height: size.height * scale,
  };
  const top = avoidTitlebarOverlay(box, forbidden);
  const cx = box.x + box.width / 2;
  const cy = top + box.height / 2;
  return `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
}

/** 팻말 왼쪽 위(설계 §3.5) — `(ZONE_SIGNS[z].x + 2) × 배율`, `ZONE_SIGNS[z].y × 배율`,
 * 창 버튼 띠를 피해 아래로 밀 수 있다(x는 그대로). */
function signTransform(
  origin: Point,
  maxWidth: number,
  scale: number,
  forbidden: Rect | null,
): string {
  const x = (origin.x + SIGN_INSET) * scale;
  const box: Rect = {
    x,
    y: origin.y * scale,
    width: maxWidth,
    height: SIGN_SIZE.height * scale,
  };
  const top = avoidTitlebarOverlay(box, forbidden);
  return `translate(${x}px, ${top}px)`;
}

function countText(hidden: number, waiting: boolean, suffix: string): string {
  return `${waiting ? "!" : ""}+${hidden}${suffix}`;
}

export function createSignOverlay(container: HTMLElement): SignOverlay {
  let forbidden: Rect | null = null;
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
      transform: signTransform(signOrigin, maxWidth, scale, forbidden),
      className: SIGN_CLASS,
      hidden: zone === null,
      zIndex: "",
      maxWidth,
    });
    const hidden = zone?.hidden ?? 0;
    write(overflow, {
      text: zone === null ? "" : countText(hidden, zone.hiddenWaiting, ""),
      transform: centeredTransform(
        overflowOrigin,
        ZONE_OVERFLOW_SIZE,
        scale,
        forbidden,
      ),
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
        transform: centeredTransform(
          TEAM_OVERFLOW,
          TEAM_OVERFLOW_SIZE,
          safe,
          forbidden,
        ),
        className: countClass(board.hiddenTeamsWaiting),
        hidden: board.hiddenTeams === 0,
        zIndex: "",
        maxWidth: TEAM_OVERFLOW_SIZE.width * safe,
      });
    },
    setForbidden(rect) {
      forbidden = rect;
    },
    destroy() {
      for (const tag of [...signs, ...overflows, teamOverflow]) tag.el.remove();
      signs.length = 0;
      overflows.length = 0;
    },
  };
}
