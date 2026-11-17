/**
 * 오버레이 이름표 테스트 도우미 — 이름표 프레임 만들기·이름표 요소 찾기·컨테이너 준비.
 * `overlay-label-fit*.test.ts`·`overlay-label-zone.test.ts`가 함께 쓴다(테스트 파일만
 * import한다, 앱 코드는 쓰지 않음).
 */

import type { CharacterFrame } from "./director.ts";

/** 글자 수 × 10px로 어림잡는 가짜 측정기. */
export const charWidth = (text: string): number => Array.from(text).length * 10;

export function labelFrame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 100,
    y: 90,
    pose: "stand",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: 0,
    zone: 0,
    monitor: null,
    bubble: "",
    status: "working",
    label: "office-3d",
    folder: "app",
    visible: true,
    roleIcon: "crown",
    lead: true,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}

export function labelIn(container: HTMLElement, key = "a"): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="label"]`,
  );
  if (el === null) throw new Error("이름표가 없다");
  return el;
}
