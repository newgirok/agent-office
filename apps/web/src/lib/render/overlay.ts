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
import { CHARACTER_FOOT } from "./sprites/character-sprites.ts";
import styles from "./overlay.module.css";

export interface Overlay {
  update(frames: readonly CharacterFrame[], scale: number): void;
  destroy(): void;
}

/** 머리(틀 위끝) 위로 띄우는 논리 px — 머리 위 아이콘(높이 11 + 빈칸)을 가리지 않게. */
const BUBBLE_GAP = 13;
/** 발밑에서 이름표 위끝까지 논리 px. */
const LABEL_GAP = 1;
/**
 * 최대 폭(CSS px) — 요소에 직접 넣어 이 값 하나만 쓴다. 가로 중심을
 * [반폭, 사무실 폭 × 배율 − 반폭] 안에 붙잡아 사무실 밖으로 나가지 않게 한다
 * (왼쪽은 잘리고, 오른쪽은 스크롤바를 만들어 배율이 오르내리는 고리를 막음).
 * 실제 폭을 재지 않는다 — 매 틱 레이아웃 읽기를 피하려고 최대 폭의 반을 쓴다.
 */
export const BUBBLE_MAX_WIDTH = 192;
export const LABEL_MAX_WIDTH = 100;
/** 기다림은 늘 맨 위 — 나머지 z-index는 발 y(0~192)라 이보다 작다. */
const WAITING_Z = 1000;

/** CSS Modules 이름 — 없는 이름이면 빈 글(타입상 `string | undefined`라 한 번 접는다). */
function cls(name: string): string {
  return styles[name] ?? "";
}

const BUBBLE_CLASSES = [cls("tag"), cls("bubble"), cls("oneLine")];
const LABEL_CLASSES = [cls("tag"), cls("label"), cls("oneLine")];

const STATUS_CLASS: Partial<Record<Status, string>> = {
  waiting: cls("waiting"),
  failed: cls("failed"),
  done: cls("done"),
};

/** 한 요소와 마지막으로 쓴 값 — 같으면 다시 쓰지 않는다. */
interface Tag {
  readonly el: HTMLDivElement;
  text: string | null;
  transform: string;
  className: string;
  hidden: boolean | null;
  zIndex: string;
}

interface TagState {
  readonly text: string;
  readonly transform: string;
  readonly className: string;
  readonly hidden: boolean;
  readonly zIndex: string;
}

interface Entry {
  readonly bubble: Tag;
  readonly label: Tag;
}

function makeTag(
  container: HTMLElement,
  key: string,
  part: string,
  maxWidth: number,
): Tag {
  const el = container.ownerDocument.createElement("div");
  el.dataset.key = key;
  el.dataset.part = part;
  el.style.maxWidth = `${maxWidth}px`;
  container.appendChild(el);
  return {
    el,
    text: null,
    transform: "",
    className: "",
    hidden: null,
    zIndex: "",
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
}

function classOf(base: readonly string[], status: Status): string {
  const extra = STATUS_CLASS[status];
  return (extra === undefined ? base : [...base, extra]).join(" ");
}

function wholeScale(scale: number): number {
  return Number.isFinite(scale) ? Math.max(1, Math.floor(scale)) : 1;
}

/** 가로 중심을 사무실 안으로 — 폭 `maxWidth`인 요소가 양끝을 넘지 않게. */
function inside(x: number, maxWidth: number, scale: number): number {
  const half = maxWidth / 2;
  return Math.min(Math.max(x, half), OFFICE_WIDTH * scale - half);
}

export function createOverlay(container: HTMLElement): Overlay {
  const entries = new Map<string, Entry>();

  function entryFor(key: string): Entry {
    let entry = entries.get(key);
    if (entry === undefined) {
      entry = {
        bubble: makeTag(container, key, "bubble", BUBBLE_MAX_WIDTH),
        label: makeTag(container, key, "label", LABEL_MAX_WIDTH),
      };
      entries.set(key, entry);
    }
    return entry;
  }

  function place(f: CharacterFrame, scale: number): void {
    const entry = entryFor(f.key);
    const x = f.x * scale;
    const bubbleX = inside(x, BUBBLE_MAX_WIDTH, scale);
    const labelX = inside(x, LABEL_MAX_WIDTH, scale);
    const head = (f.y - CHARACTER_FOOT.y - BUBBLE_GAP) * scale;
    const foot = (f.y + LABEL_GAP) * scale;
    const zIndex = String(f.status === "waiting" ? WAITING_Z : f.y);
    write(entry.bubble, {
      text: f.bubble,
      transform: `translate(${bubbleX}px, ${head}px) translate(-50%, -100%)`,
      className: classOf(BUBBLE_CLASSES, f.status),
      hidden: !f.visible || f.bubble === "",
      zIndex,
    });
    write(entry.label, {
      text: f.label,
      transform: `translate(${labelX}px, ${foot}px) translateX(-50%)`,
      className: classOf(LABEL_CLASSES, f.status),
      hidden: !f.visible || f.label === "",
      zIndex,
    });
  }

  return {
    update(frames, scale) {
      const whole = wholeScale(scale);
      const seen = new Set<string>();
      for (const f of frames) {
        if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
        seen.add(f.key);
        place(f, whole);
      }
      for (const [key, entry] of entries) {
        if (seen.has(key)) continue;
        entry.bubble.el.remove();
        entry.label.el.remove();
        entries.delete(key);
      }
    },
    destroy() {
      for (const entry of entries.values()) {
        entry.bubble.el.remove();
        entry.label.el.remove();
      }
      entries.clear();
    },
  };
}
