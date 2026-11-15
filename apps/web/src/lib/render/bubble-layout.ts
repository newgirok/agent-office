/**
 * 말풍선 겹침 피하기 — 설계 §3.8. 지도 라벨의 표준 방식(순위대로 놓고, 자리
 * 후보를 차례로 시도)을 따른다. 기다림(rank 0)은 후보가 다 겹쳐도 숨기지
 * 않고 ① 자리에 둔다. 폭은 `overlay.ts`가 이미 잰 값을 받기만 한다 — 여기선
 * 매 틱 레이아웃을 읽지 않는다(S5 전역 제약).
 */

import type { Status } from "@agent-office/shared/screen";
import type { Anchor } from "./overlay-anchor.ts";
import { TAIL_INSET, anchor } from "./overlay-anchor.ts";
import {
  BUBBLE_BOX_HEIGHT,
  boxFromAnchor,
  type Rect,
} from "./overlay-titlebar.ts";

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
  /** 띠 피하기 전 말풍선 아래끝, 화면 px. */
  readonly head: number;
  /** 잰 폭을 최대 폭으로 자른 값, CSS px. */
  readonly width: number;
}

export interface BubblePlacement {
  readonly anchor: Anchor;
  /** 띠 피하기까지 거친 최종 말풍선 아래끝. */
  readonly head: number;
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

function tryPlace(
  at: Anchor,
  req: BubbleRequest,
  officeWidth: number,
  avoid: (at: Anchor, width: number, rawHead: number) => number,
): { readonly head: number; readonly box: Rect } | null {
  const head = avoid(at, req.width, req.head);
  const box = boxFromAnchor(
    at,
    req.width,
    head - BUBBLE_BOX_HEIGHT,
    BUBBLE_BOX_HEIGHT,
  );
  return inBounds(box, officeWidth) ? { head, box } : null;
}

export function layoutBubbles(
  requests: readonly BubbleRequest[],
  options: {
    officeWidth: number;
    maxWidth: number;
    shownBefore: ReadonlySet<string>;
    avoid: (at: Anchor, width: number, rawHead: number) => number;
  },
): ReadonlyMap<string, BubblePlacement> {
  const { officeWidth, maxWidth, shownBefore, avoid } = options;
  const ordered = [...requests].sort((a, b) => order(a, b, shownBefore));
  const placedBoxes: Rect[] = [];
  const result = new Map<string, BubblePlacement>();

  for (const req of ordered) {
    const candidates = candidatesFor(req.x, maxWidth, officeWidth);
    let picked: {
      readonly at: Anchor;
      readonly head: number;
      readonly box: Rect;
    } | null = null;
    for (const at of candidates) {
      const tried = tryPlace(at, req, officeWidth, avoid);
      if (tried === null) continue;
      if (placedBoxes.some((p) => overlaps(tried.box, p))) continue;
      picked = { at, ...tried };
      break;
    }
    if (picked === null) {
      if (req.rank !== 0) continue; // waiting이 아니면 숨긴다.
      const at = candidates[0];
      const head = avoid(at, req.width, req.head);
      const box = boxFromAnchor(
        at,
        req.width,
        head - BUBBLE_BOX_HEIGHT,
        BUBBLE_BOX_HEIGHT,
      );
      picked = { at, head, box };
    }
    placedBoxes.push(picked.box);
    result.set(req.key, { anchor: picked.at, head: picked.head });
  }
  return result;
}
