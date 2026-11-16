/**
 * 말풍선·이름표 한 요소의 상태 보관 — 설계 §5.6. 같은 값이면 DOM에 다시
 * 쓰지 않는다(12fps × 여러 명에서 레이아웃이 쓸데없이 돌지 않게). `overlay.ts`가
 * 이미 250줄이라 여기로 옮겼다.
 */

import type { IconArt } from "./head-icon-art.ts";

/** 캐릭터 하나의 말풍선·꼬리·이름표·머리 위 아이콘·역할 아이콘 칸 — `overlay.ts`·
 * `overlay-bubble.ts`·`overlay-icon.ts`가 함께 쓴다. */
export interface Entry {
  readonly bubble: Tag;
  /** 말풍선 아래 꼬리 — 정렬과 상관없이 주인 머리 위를 가리킨다. */
  readonly tail: Tag;
  readonly label: Tag;
  readonly icon: IconCell;
  readonly role: IconCell;
}

/** 아이콘 칸 — 자식은 SVG 하나, `art`는 지금 그 SVG의 그림(바뀔 때만 자식을 바꾼다). */
export interface IconCell {
  readonly tag: Tag;
  art: IconArt | null;
}

/** 한 요소와 마지막으로 쓴 값 — 같으면 다시 쓰지 않는다. */
export interface Tag {
  readonly el: HTMLElement;
  text: string | null;
  transform: string;
  className: string;
  hidden: boolean | null;
  zIndex: string;
  maxWidth: number | null;
  ariaLabel: string | null;
}

export interface TagState {
  readonly text: string;
  readonly transform: string;
  readonly className: string;
  readonly hidden: boolean;
  readonly zIndex: string;
  readonly maxWidth: number | null;
  /** 이름표만 쓴다(접근 이름) — 나머지는 안 준다. */
  readonly ariaLabel?: string | null;
}

/**
 * `part` 칸은 보통 `div`지만, 이름표(`"label"`)는 `button`으로 만들어 누르기·
 * 키보드(Enter·Space)가 되게 한다(설계 §3.2). `data-agent-key`는 장면의 클릭
 * 판정(`office-pick.ts`)이 찾는 표식 — 이름표(버튼이라 자동) 말고도 역할
 * 아이콘처럼 누르기만 되는 칸은 `pickable`로 켠다(버튼은 아니라 키보드 대상이
 * 안 됨, 이름표만 Tab이 간다).
 */
export function makeTag(
  container: HTMLElement,
  key: string,
  part: string,
  tagName: "div" | "button" = "div",
  pickable: boolean = tagName === "button",
): Tag {
  const el = container.ownerDocument.createElement(tagName);
  el.dataset.key = key;
  el.dataset.part = part;
  if (tagName === "button") (el as HTMLButtonElement).type = "button";
  if (pickable) el.dataset.agentKey = key;
  container.appendChild(el);
  return {
    el,
    text: null,
    transform: "",
    className: "",
    hidden: null,
    zIndex: "",
    maxWidth: null,
    ariaLabel: null,
  };
}

export function write(tag: Tag, next: TagState): void {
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
  const ariaLabel = next.ariaLabel ?? null;
  if (tag.ariaLabel !== ariaLabel) {
    if (ariaLabel === null) tag.el.removeAttribute("aria-label");
    else tag.el.setAttribute("aria-label", ariaLabel);
    tag.ariaLabel = ariaLabel;
  }
}
