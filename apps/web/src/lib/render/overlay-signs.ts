/**
 * 팀 팻말·구역 넘침 `+N`·팀 넘침 `+N팀` DOM — 설계 §3.5. 판 그림(팻말·`+N팀`)은
 * 3D 렌더러(`render3d/signs.ts`)가 그린다. 이 모듈은 그 위에 얹는 글자만
 * `textContent`로 적는다(S5 — `innerHTML` 금지). 구역 4개 + 팀 전체 요소를
 * 한 번만 만들어 재사용하고, 바뀐 값만 DOM에 쓴다(`overlay-tag.ts`). 기준점은 판 자리를
 * 투영한 정수 CSS px(`overlay-points.ts`). 팻말·`+N팀` 판은 남쪽을 보고 서 있어 글도
 * 판 면 기울기(`PLATE_SKEW`)로 붙인다.
 */

import type { OfficeBoard } from "./team-seating.ts";
import {
  TEAM_OVERFLOW_SIZE,
  ZONE_COUNT,
  ZONE_OVERFLOW_SIZE,
} from "./office-layout.ts";
import { WAITING_Z } from "./overlay-bubble.ts";
import {
  PLATE_SKEW,
  SIGN_TEXT_WIDTH,
  signPoint,
  teamOverflowPoint,
  zoneOverflowPoint,
} from "./overlay-points.ts";
import type { Tag } from "./overlay-tag.ts";
import { makeTag, write } from "./overlay-tag.ts";
import styles from "./overlay.module.css";
import type { ScreenPoint, ViewFit } from "./view-fit.ts";

export interface SignOverlay {
  update(board: OfficeBoard, fit: ViewFit): void;
  destroy(): void;
}

/** 팻말 글자는 기다림 말풍선(최대 `WAITING_Z`)보다 늘 위 — 안 그러면 아래 구역 리드가
 * 기다릴 때 그 말풍선이 위 구역 팻말을 덮는다. */
const SIGN_Z = String(WAITING_Z + 1);

function cls(name: string): string {
  return styles[name] ?? "";
}

const TAG_CLASS = cls("tag");
const SIGN_CLASS_BASE = `${TAG_CLASS} ${cls("oneLine")} ${cls("sign")}`.trim();
/** 작은 창이 아니면 말풍선 글자와 같은 12px(`.signLarge`가 font-size·line-height를 덮어씀). */
const SIGN_CLASS_LARGE = `${SIGN_CLASS_BASE} ${cls("signLarge")}`.trim();
const COUNT_CLASS = `${TAG_CLASS} ${cls("count")}`.trim();
const WAITING_CLASS = cls("waiting");

/** 작은 창은 8px, 그 밖엔 말풍선과 같은 12px(§3.7 작은 창 글자 규칙과는 별개 —
 * 팻말은 작은 창에서도 보여야 해서 숨기지 않고 크기만 바꾼다). */
function signClassName(small: boolean): string {
  return small ? SIGN_CLASS_BASE : SIGN_CLASS_LARGE;
}

function countClass(waiting: boolean): string {
  return waiting ? `${COUNT_CLASS} ${WAITING_CLASS}` : COUNT_CLASS;
}

/** 기준점 `at`에 둔다. `skew`면 판 면 기울기로 — 팻말은 글 왼쪽 끝·세로 가운데,
 * 그 밖은 요소 가운데가 기준점. 숨을 칸(`at` 없음)은 위치를 쓰지 않으니 빈 글. */
function placed(
  at: ScreenPoint | null,
  skew: boolean,
  align: "start" | "center",
): string {
  if (at === null) return "";
  const shift =
    align === "start" ? "translate(0, -50%)" : "translate(-50%, -50%)";
  const tilt = skew ? ` ${PLATE_SKEW}` : "";
  return `translate(${at.x}px, ${at.y}px)${tilt} ${shift}`;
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

  function writeZone(z: number, board: OfficeBoard, fit: ViewFit): void {
    const sign = signs[z];
    const overflow = overflows[z];
    if (sign === undefined || overflow === undefined) return;
    const signAt = signPoint(z, fit);
    const overflowAt = zoneOverflowPoint(z, fit);
    const zone = board.zones[z] ?? null;
    write(sign, {
      text: zone?.name ?? "",
      transform: placed(signAt, true, "start"),
      className: signClassName(fit.small),
      hidden: zone === null || signAt === null,
      zIndex: SIGN_Z,
      maxWidth: Math.round(SIGN_TEXT_WIDTH * fit.logicalScale),
    });
    const hidden = zone?.hidden ?? 0;
    write(overflow, {
      text: zone === null ? "" : countText(hidden, zone.hiddenWaiting, ""),
      transform: placed(overflowAt, false, "center"),
      className: countClass(zone?.hiddenWaiting ?? false),
      hidden: zone === null || hidden === 0 || overflowAt === null,
      zIndex: "",
      maxWidth: Math.round(ZONE_OVERFLOW_SIZE.width * fit.logicalScale),
    });
  }

  return {
    update(board, fit) {
      for (let z = 0; z < ZONE_COUNT; z += 1) writeZone(z, board, fit);
      write(teamOverflow, {
        text: countText(board.hiddenTeams, board.hiddenTeamsWaiting, "팀"),
        transform: placed(teamOverflowPoint(fit), true, "center"),
        className: countClass(board.hiddenTeamsWaiting),
        hidden: board.hiddenTeams === 0,
        zIndex: "",
        maxWidth: Math.round(TEAM_OVERFLOW_SIZE.width * fit.logicalScale),
      });
    },
    destroy() {
      for (const tag of [...signs, ...overflows, teamOverflow]) tag.el.remove();
      signs.length = 0;
      overflows.length = 0;
    },
  };
}
