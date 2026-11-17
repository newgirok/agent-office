/**
 * 말풍선 겹침 피하기 — 설계 §3.8. 지도 라벨의 표준 방식(순위대로 놓고, 자리
 * 후보를 차례로 시도)을 따른다. 기다림(rank 0)은 후보가 다 겹쳐도 숨기지
 * 않고 ① 자리에 둔다 — 단 `forceWaiting`이 false(작은 창, 설계 §2.6)면 기다림도
 * 다른 순위처럼 뺀다(머리 위 "!"는 그대로). 폭은 `overlay.ts`가 이미 잰 값을 받기만 한다 — 여기선
 * 매 틱 레이아웃을 읽지 않는다(S5 전역 제약). 보이는 이웃 이름표 상자도 이미 놓인 말풍선과
 * 같은 장애물이다(같은 후보 순서·최소 간격 — 최종 리뷰 Ruling 7, 설계 §3.6 "이름표·말풍선이
 * 서로 덮어 못 읽게 되지 않음"). 주인 자신의 이름표는 빼고, 억지로 두는 기다림은 그대로 겹친다.
 * 막힘(rank 1)은 이유 글이 말풍선에만 보여 이름표 때문에 숨지 않는다 — 이름표를 피할 자리가
 * 없으면 이름표 검사만 풀어 다시 고른다(말풍선끼리 규칙은 그대로, Ruling 8).
 */

import type { Status } from "@agent-office/shared/screen";
import type { Anchor } from "./overlay-anchor.ts";
import { TAIL_INSET, anchor } from "./overlay-anchor.ts";
import { statusBorderPx } from "./status-border.ts";

/** `.bubble`의 `line-height: 16px`(overlay.module.css, overlay-css.test.ts가 묶음). */
export const BUBBLE_LINE_HEIGHT_PX = 16;
/** `.bubble`의 `padding: 2px 6px` — 위·아래 한쪽. */
export const BUBBLE_PADDING_Y_PX = 2;

/** 이웃 말풍선 상자 사이 최소 간격(Task B5) — `?demo=all` 1280×800·960×608에서 2px로
 * 붙는 쌍을 playwright로 재현해 잡았다. 억지로 두는 기다림(forceWaiting)은 그대로
 * 겹칠 수 있다 — 이미 자리가 없다는 뜻이라 간격을 더 늘릴 자리도 없다. */
export const MIN_BUBBLE_GAP_PX = 4;

/** `.bubble`의 CSS 높이(line-height + 위아래 padding + 위아래 테두리) — 말풍선끼리
 * 겹치는지 재는 상자 높이. 상태 테두리(기다림·막힘·끝남 2px)면 24, 아니면 22. */
export function bubbleBoxHeight(status: Status): number {
  return (
    BUBBLE_LINE_HEIGHT_PX + 2 * BUBBLE_PADDING_Y_PX + 2 * statusBorderPx(status)
  );
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** `at`(정렬 기준점·정렬)·고정 폭·높이로 요소의 가로·세로 범위(Rect)를 만든다.
 * `top`은 요소의 위쪽 끝 y. */
export function boxFromAnchor(
  at: Anchor,
  width: number,
  top: number,
  height: number,
): Rect {
  const x =
    at.align === "start"
      ? at.x
      : at.align === "end"
        ? at.x - width
        : at.x - width / 2;
  return { x, y: top, width, height };
}

/** waiting 0, failed 1, 리드 working 2, 멤버 working 3, 그 밖(done·idle) 4. */
export function bubbleRank(status: Status, lead: boolean): number {
  if (status === "waiting") return 0;
  if (status === "failed") return 1;
  if (status === "working") return lead ? 2 : 3;
  return 4;
}

export interface BubbleRequest {
  readonly key: string;
  readonly rank: number;
  readonly updatedAt: number;
  /** 주인(캐릭터) x, 화면(배율 곱) px. */
  readonly x: number;
  /** 말풍선 아래끝, 화면 px. */
  readonly head: number;
  /** 잰 폭을 최대 폭으로 자른 값, CSS px. */
  readonly width: number;
  /** 상자 높이, CSS px(`bubbleBoxHeight` — 상태 테두리에 따라 다르다). */
  readonly height: number;
}

export interface BubblePlacement {
  readonly anchor: Anchor;
  /** 말풍선 아래끝(요청 그대로). */
  readonly head: number;
}

/** 장애물로 보는 이름표 상자(CSS px) — `key`는 그 이름표 주인(자기 말풍선엔 장애물 아님). */
export interface LabelObstacle extends Rect {
  readonly key: string;
}

/** `box`가 주인(`owner`)이 아닌 이름표 하나라도 최소 간격 안으로 들어오는지 — 틱마다
 * 클로저를 안 만들게 for 문으로. */
function nearLabel(
  box: Rect,
  owner: string,
  labels: readonly LabelObstacle[],
): boolean {
  for (const label of labels) {
    if (label.key !== owner && tooClose(box, label)) return true;
  }
  return false;
}

function order(
  a: BubbleRequest,
  b: BubbleRequest,
  shownBefore: ReadonlySet<string>,
): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const aShown = shownBefore.has(a.key);
  const bShown = shownBefore.has(b.key);
  if (aShown !== bShown) return aShown ? -1 : 1;
  if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** `b`를 사방 `MIN_BUBBLE_GAP_PX`만큼 부풀린 상자와 겹치는지 — 실제로 안 겹쳐도
 * 간격이 그보다 좁으면 자리 후보를 버리게 한다. */
function tooClose(a: Rect, b: Rect): boolean {
  return overlaps(a, {
    x: b.x - MIN_BUBBLE_GAP_PX,
    y: b.y - MIN_BUBBLE_GAP_PX,
    width: b.width + 2 * MIN_BUBBLE_GAP_PX,
    height: b.height + 2 * MIN_BUBBLE_GAP_PX,
  });
}

function inBounds(box: Rect, officeWidth: number): boolean {
  return box.x >= 0 && box.x + box.width <= officeWidth;
}

/** 후보 ①가운데(가장자리면 끝 정렬) ②오른쪽 펼침(start) ③왼쪽 펼침(end). */
function candidatesFor(
  x: number,
  maxWidth: number,
  officeWidth: number,
): readonly [Anchor, Anchor, Anchor] {
  return [
    anchor(x, maxWidth, officeWidth),
    { x: Math.max(0, x - TAIL_INSET), align: "start" },
    { x: Math.min(officeWidth, x + TAIL_INSET), align: "end" },
  ];
}

function bubbleBox(at: Anchor, req: BubbleRequest): Rect {
  return boxFromAnchor(at, req.width, req.head - req.height, req.height);
}

/** 후보를 차례로 — 사무실 안, 놓인 말풍선과 최소 간격, (`avoidLabels`면) 이웃 이름표와
 * 최소 간격을 모두 지키는 첫 자리. 없으면 null. */
function pick(
  req: BubbleRequest,
  candidates: readonly Anchor[],
  placedBoxes: readonly Rect[],
  officeWidth: number,
  labels: readonly LabelObstacle[] | null,
): { readonly at: Anchor; readonly box: Rect } | null {
  for (const at of candidates) {
    const box = bubbleBox(at, req);
    if (!inBounds(box, officeWidth)) continue;
    if (placedBoxes.some((p) => tooClose(box, p))) continue;
    if (labels !== null && nearLabel(box, req.key, labels)) continue;
    return { at, box };
  }
  return null;
}

export function layoutBubbles(
  requests: readonly BubbleRequest[],
  options: {
    officeWidth: number;
    maxWidth: number;
    shownBefore: ReadonlySet<string>;
    /** 후보가 다 겹친 기다림을 ① 자리에 억지로 둘지(큰 창 true, 작은 창 false). */
    forceWaiting: boolean;
    /** 보이는 이름표 상자 — 말풍선이 덮지 않게 피한다(없으면 빈 배열). */
    labels: readonly LabelObstacle[];
  },
): ReadonlyMap<string, BubblePlacement> {
  const { officeWidth, maxWidth, shownBefore, forceWaiting, labels } = options;
  const ordered = [...requests].sort((a, b) => order(a, b, shownBefore));
  const placedBoxes: Rect[] = [];
  const result = new Map<string, BubblePlacement>();

  for (const req of ordered) {
    const candidates = candidatesFor(req.x, maxWidth, officeWidth);
    let picked = pick(req, candidates, placedBoxes, officeWidth, labels);
    if (picked === null && req.rank === 1) {
      picked = pick(req, candidates, placedBoxes, officeWidth, null);
    }
    if (picked === null) {
      if (req.rank !== 0 || !forceWaiting) continue; // 억지로 둘 기다림이 아니면 숨긴다.
      const at = candidates[0];
      picked = { at, box: bubbleBox(at, req) };
    }
    placedBoxes.push(picked.box);
    result.set(req.key, { anchor: picked.at, head: req.head });
  }
  return result;
}
