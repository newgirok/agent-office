/**
 * 말풍선·꼬리 한 틀 준비·쓰기 — `overlay.ts`에서 나눔(250줄 제한). 겹침 배치
 * (`bubble-layout.ts`)는 모든 캐릭터의 요청을 모은 뒤 한 번에 돌아야 하므로,
 * 여기는 그 전후 — 캐릭터 한 명의 요청을 만들고(`prepareBubble`), 배치 결과를
 * 받아 DOM에 쓴다(`writeBubbleEntry`). 이름표(`overlay.ts`)는 겹침 배치와
 * 무관해 여기 두지 않는다.
 */

import type { Status } from "@agent-office/shared/screen";
import {
  bubbleBoxHeight,
  bubbleRank,
  type BubblePlacement,
  type BubbleRequest,
} from "./bubble-layout.ts";
import type { CharacterFrame } from "./director.ts";
import { failureText } from "./failure-text.ts";
import type { Align, Anchor } from "./overlay-anchor.ts";
import { ICON_CSS_PIXEL } from "./overlay-icon.ts";
import type { Entry } from "./overlay-tag.ts";
import { write } from "./overlay-tag.ts";
import type { ScreenPoint } from "./view-fit.ts";
import styles from "./overlay.module.css";

/** 머리 위 점에서 말풍선 아래끝까지 CSS px — 머리 위 아이콘(높이 11칸 × 2) + 틈 4. */
const ICON_ROOM_PX = 11 * ICON_CSS_PIXEL + 4;
/** 기다림 아이콘 위 말풍선만 더 띄우는 CSS px — 아이콘이 튀고 꼬리가 말풍선 아래로
 * 내려와도 배지에 닿지 않게. */
const ALERT_ROOM_PX = 8;
/** 기다림은 늘 맨 위 — 나머지 z-index는 발 x + y(0~768)라 이보다 작다. */
const WAITING_Z = 1000;
/** 막힘은 기다림 바로 밑 — 일하는 중 말풍선 밑에 깔리지 않게(설계 §2.2). */
export const FAILED_Z = 999;

function cls(name: string): string {
  return styles[name] ?? "";
}

const ALIGN_CLASS: Readonly<Record<Align, string>> = {
  start: cls("alignStart"),
  center: cls("alignCenter"),
  end: cls("alignEnd"),
};

function withAlign(base: readonly string[]): Record<Align, readonly string[]> {
  return {
    start: [...base, ALIGN_CLASS.start],
    center: [...base, ALIGN_CLASS.center],
    end: [...base, ALIGN_CLASS.end],
  };
}

const BUBBLE_CLASSES = withAlign([cls("tag"), cls("bubble"), cls("oneLine")]);
const TAIL_CLASSES = [cls("tail")];

const STATUS_CLASS: Partial<Record<Status, string>> = {
  waiting: cls("waiting"),
  failed: cls("failed"),
  done: cls("done"),
};

/** 보이는 말풍선 글 — 막힘은 항상 `failureText`, 글이 비어도 놓치면 안 되는
 * 기다림만 기본 문구를 보인다(그 밖의 빈 글은 ""). 기록 모으기(`agent-history.ts`)도
 * 같은 규칙을 쓰려고 내보낸다. */
export function visibleBubbleText(status: Status, bubble: string): string {
  if (status === "failed") return failureText(bubble);
  if (bubble !== "") return bubble;
  return status === "waiting" ? "기다리는 중" : "";
}

function bubbleText(f: CharacterFrame): string {
  return visibleBubbleText(f.status, f.bubble);
}

function classOf(base: readonly string[], status: Status): string {
  const extra = STATUS_CLASS[status];
  return (extra === undefined ? base : [...base, extra]).join(" ");
}

/** 말풍선 한 틀을 쓰기 전까지 들고 있는 값 — 겹침 배치(`layoutBubbles`)는
 * 모든 말풍선을 모은 뒤 한 번에 돈다. */
export interface Prepared {
  readonly f: CharacterFrame;
  readonly entry: Entry;
  readonly x: number;
  readonly text: string;
  readonly bubbleHidden: boolean;
  readonly zIndex: string;
}

/** z-index — 기다림은 맨 위, 막힘은 그다음, 그 밖은 카메라에 가까울수록(발 x + y가 클수록) 위. 걷는
 * 중의 소수 좌표는 반올림(z-index는 정수만 받는다). */
export function zIndexOf(f: CharacterFrame): string {
  if (f.status === "waiting") return String(WAITING_Z);
  if (f.status === "failed") return String(FAILED_Z);
  return String(Math.round(f.x + f.y));
}

/** 겹침 배치용 자료 하나를 만든다. 작은 창 규칙으로 숨을 말풍선은 겹침 배치
 * 후보에도 넣지 않는다(§3.7 — 기다림·막힘만 후보가 된다). `head`는 머리 위 점. */
export function prepareBubble(
  f: CharacterFrame,
  entry: Entry,
  head: ScreenPoint,
  small: boolean,
  maxWidth: number,
  measure: (text: string, status: Status) => number,
): { prepared: Prepared; request: BubbleRequest | null } {
  const x = head.x;
  const text = bubbleText(f);
  const hide = small && f.status !== "waiting" && f.status !== "failed";
  // 퇴장 중(문으로 걸어 나가는 중)이면 예외 없이 말풍선을 숨긴다 — 이미 끝난
  // 일의 말이 문까지 따라가지 않게(설계 §5).
  const bubbleHidden = !f.visible || text === "" || hide || f.leaving;
  const zIndex = zIndexOf(f);
  const prepared: Prepared = { f, entry, x, text, bubbleHidden, zIndex };
  if (bubbleHidden) return { prepared, request: null };
  const room = f.icon === "alert" ? ALERT_ROOM_PX : 0;
  const width = Math.min(measure(text, f.status), maxWidth);
  const request: BubbleRequest = {
    key: f.key,
    rank: bubbleRank(f.status, f.lead),
    updatedAt: f.updatedAt,
    x,
    head: head.y - ICON_ROOM_PX - room,
    width,
    height: bubbleBoxHeight(f.status),
  };
  return { prepared, request };
}

/** 배치 결과(`placement`, 없으면 겹쳐서 숨김)로 말풍선·꼬리를 쓴다. */
export function writeBubbleEntry(
  p: Prepared,
  placement: BubblePlacement | undefined,
  maxWidth: number,
): void {
  const { f, entry, x, text, bubbleHidden, zIndex } = p;
  const hidden = bubbleHidden || placement === undefined;
  const at: Anchor = placement?.anchor ?? { x, align: "center" };
  const head = placement?.head ?? 0;
  write(entry.bubble, {
    text,
    // 정렬 몫(-50%·-100% 등)은 정렬 클래스의 CSS `translate`가 맡는다.
    transform: `translate(${at.x}px, ${head}px)`,
    className: classOf(BUBBLE_CLASSES[at.align], f.status),
    hidden,
    zIndex,
    maxWidth,
  });
  write(entry.tail, {
    text: "",
    // 꼬리는 겹침 배치와 상관없이 늘 주인 x를 가리킨다.
    transform: `translate(${x}px, ${head}px) translate(-50%, -50%) rotate(45deg)`,
    className: classOf(TAIL_CLASSES, f.status),
    hidden,
    zIndex,
    maxWidth: null,
  });
}
