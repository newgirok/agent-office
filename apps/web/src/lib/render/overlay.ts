/**
 * 말풍선·이름표 오버레이 — 설계 §3.3·§5.6·§5.7.
 *
 * 캔버스 위 DOM 요소에 글을 **`textContent`로만** 적는다(S5 — `innerHTML` 금지).
 * key마다 말풍선·이름표 요소를 하나씩 만들어 재사용하고, 위치는
 * (논리 좌표 × 배율)을 캔버스 왼쪽 위 기준 `transform`으로 준다. 글자 크기는
 * 배율과 상관없이 CSS에서 고정. 매 틱 불리지만 바뀐 값만 DOM에 쓴다
 * (같은 글·위치를 다시 쓰면 12fps × 여러 명에서 레이아웃이 쓸데없이 돈다).
 */

import type { Status } from "@agent-office/shared/screen";
import type { CharacterFrame } from "./director.ts";
import { OFFICE_WIDTH } from "./office-layout.ts";
import type { Align } from "./overlay-anchor.ts";
import { anchor } from "./overlay-anchor.ts";
import { bubbleHeadY, labelFootY, type Rect } from "./overlay-titlebar.ts";
import { CHARACTER_FOOT } from "./sprites/character-sprites.ts";
import styles from "./overlay.module.css";

export interface Overlay {
  update(frames: readonly CharacterFrame[], scale: number): void;
  /** 창 버튼 띠(host 기준 — Ruling 24) — 바뀔 때만 부르면 된다. */
  setForbidden(rect: Rect | null): void;
  destroy(): void;
}

/** 머리(틀 위끝) 위로 띄우는 논리 px — 머리 위 아이콘(높이 11 + 빈칸)을 가리지 않게. */
const BUBBLE_GAP = 13;
/**
 * 기다림 아이콘 위 말풍선만 더 띄우는 논리 px — 아이콘이 2px 튀고 꼬리가
 * 말풍선 아래로 내려와도(배율 2에서 약 3px) 배지에 닿지 않게.
 */
const ALERT_BUBBLE_ROOM = 4;
/** 발밑에서 이름표 위끝까지 논리 px. */
const LABEL_GAP = 1;
/**
 * 최대 폭(CSS px) — 요소에 직접 넣어 이 값 하나만 쓴다. 가장자리에서는 정렬
 * 기준을 바꿔(`overlay-anchor.ts`) 사무실 밖으로 나가지 않게 한다(왼쪽은
 * 잘리고, 오른쪽은 스크롤바를 만들어 배율이 오르내리는 고리를 막음).
 */
export const BUBBLE_MAX_WIDTH = 192;
export const LABEL_MAX_WIDTH = 100;
/** 기다림은 늘 맨 위 — 나머지 z-index는 발 y(0~192)라 이보다 작다. */
const WAITING_Z = 1000;

/** CSS Modules 이름 — 없는 이름이면 빈 글(타입상 `string | undefined`라 한 번 접는다). */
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
const LABEL_CLASSES = withAlign([cls("tag"), cls("label"), cls("oneLine")]);
const TAIL_CLASSES = [cls("tail")];

const STATUS_CLASS: Partial<Record<Status, string>> = {
  waiting: cls("waiting"),
  failed: cls("failed"),
  done: cls("done"),
};

/** 글이 비어도 놓치면 안 되는 상태는 기본 문구를 보인다(그 밖의 빈 글은 숨김). */
const EMPTY_BUBBLE: Partial<Record<Status, string>> = {
  failed: "막혔어요",
  waiting: "기다리는 중",
};

/** 한 요소와 마지막으로 쓴 값 — 같으면 다시 쓰지 않는다. */
interface Tag {
  readonly el: HTMLDivElement;
  text: string | null;
  transform: string;
  className: string;
  hidden: boolean | null;
  zIndex: string;
  maxWidth: number | null;
}

interface TagState {
  readonly text: string;
  readonly transform: string;
  readonly className: string;
  readonly hidden: boolean;
  readonly zIndex: string;
  readonly maxWidth: number | null;
}

interface Entry {
  readonly bubble: Tag;
  /** 말풍선 아래 꼬리 — 정렬과 상관없이 주인 머리 위를 가리킨다. */
  readonly tail: Tag;
  readonly label: Tag;
}

function makeTag(container: HTMLElement, key: string, part: string): Tag {
  const el = container.ownerDocument.createElement("div");
  el.dataset.key = key;
  el.dataset.part = part;
  container.appendChild(el);
  return {
    el,
    text: null,
    transform: "",
    className: "",
    hidden: null,
    zIndex: "",
    maxWidth: null,
  };
}

function write(tag: Tag, next: TagState): void {
  if (tag.hidden !== next.hidden) {
    tag.el.hidden = next.hidden;
    tag.hidden = next.hidden;
  }
  // 숨긴 요소는 글·위치를 미뤄 둔다 — 다시 보일 때 쓴다.
  if (next.hidden) return;
  if (tag.text !== next.text) {
    tag.el.textContent = next.text;
    tag.text = next.text;
  }
  if (tag.transform !== next.transform) {
    tag.el.style.transform = next.transform;
    tag.transform = next.transform;
  }
  if (tag.className !== next.className) {
    tag.el.className = next.className;
    tag.className = next.className;
  }
  if (tag.zIndex !== next.zIndex) {
    tag.el.style.zIndex = next.zIndex;
    tag.zIndex = next.zIndex;
  }
  if (tag.maxWidth !== next.maxWidth) {
    tag.el.style.maxWidth = next.maxWidth === null ? "" : `${next.maxWidth}px`;
    tag.maxWidth = next.maxWidth;
  }
}

function classOf(base: readonly string[], status: Status): string {
  const extra = STATUS_CLASS[status];
  return (extra === undefined ? base : [...base, extra]).join(" ");
}

/** CSS px 변환용 배율 — 기기 픽셀 정수 배율과 dpr의 비율이라 분수일 수 있다. */
function safeScale(scale: number): number {
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

function removeEntry(entry: Entry): void {
  entry.bubble.el.remove();
  entry.tail.el.remove();
  entry.label.el.remove();
}

export function createOverlay(container: HTMLElement): Overlay {
  const entries = new Map<string, Entry>();
  let forbidden: Rect | null = null;

  function entryFor(key: string): Entry {
    let entry = entries.get(key);
    if (entry === undefined) {
      entry = {
        bubble: makeTag(container, key, "bubble"),
        tail: makeTag(container, key, "tail"),
        label: makeTag(container, key, "label"),
      };
      entries.set(key, entry);
    }
    return entry;
  }

  function place(f: CharacterFrame, scale: number): void {
    const entry = entryFor(f.key);
    const x = f.x * scale;
    const width = OFFICE_WIDTH * scale;
    // 작은 창(CSS 배율 2 미만, §3.7): 말풍선 최대 폭은 min(192, 사무실 CSS 폭 × 0.3).
    const maxWidth =
      scale < 2 ? Math.min(BUBBLE_MAX_WIDTH, width * 0.3) : BUBBLE_MAX_WIDTH;
    const bubbleAt = anchor(x, maxWidth, width);
    const labelAt = anchor(x, LABEL_MAX_WIDTH, width);
    const text = f.bubble === "" ? (EMPTY_BUBBLE[f.status] ?? "") : f.bubble;
    // 같은 기준에서는 기다림·막힘만 보인다 — 이름표는 그대로.
    const hide = scale < 2 && f.status !== "waiting" && f.status !== "failed";
    const bubbleHidden = !f.visible || text === "" || hide;
    const room = f.icon === "alert" ? ALERT_BUBBLE_ROOM : 0;
    const rawHead = (f.y - CHARACTER_FOOT.y - BUBBLE_GAP - room) * scale;
    const head = bubbleHeadY(bubbleAt, maxWidth, rawHead, forbidden);
    const rawFoot = (f.y + LABEL_GAP) * scale;
    const foot = labelFootY(labelAt, LABEL_MAX_WIDTH, rawFoot, forbidden);
    const zIndex = String(f.status === "waiting" ? WAITING_Z : f.y);
    write(entry.bubble, {
      text,
      // 정렬 몫(-50%·-100% 등)은 정렬 클래스의 CSS `translate`가 맡는다.
      transform: `translate(${bubbleAt.x}px, ${head}px)`,
      className: classOf(BUBBLE_CLASSES[bubbleAt.align], f.status),
      hidden: bubbleHidden,
      zIndex,
      maxWidth,
    });
    write(entry.tail, {
      text: "",
      transform: `translate(${x}px, ${head}px) translate(-50%, -50%) rotate(45deg)`,
      className: classOf(TAIL_CLASSES, f.status),
      hidden: bubbleHidden,
      zIndex,
      maxWidth: null,
    });
    write(entry.label, {
      text: f.label,
      transform: `translate(${labelAt.x}px, ${foot}px)`,
      className: classOf(LABEL_CLASSES[labelAt.align], f.status),
      hidden: !f.visible || f.label === "",
      zIndex,
      maxWidth: LABEL_MAX_WIDTH,
    });
  }

  return {
    update(frames, scale) {
      const safe = safeScale(scale);
      const seen = new Set<string>();
      for (const f of frames) {
        if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
        seen.add(f.key);
        place(f, safe);
      }
      for (const [key, entry] of entries) {
        if (seen.has(key)) continue;
        removeEntry(entry);
        entries.delete(key);
      }
    },
    setForbidden(rect) {
      forbidden = rect;
    },
    destroy() {
      for (const entry of entries.values()) removeEntry(entry);
      entries.clear();
    },
  };
}
