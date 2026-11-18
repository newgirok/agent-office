// @vitest-environment jsdom
// 맞춤 여백의 하한(8단계 설계 §2) — 실제 오버레이로 어느 자리의 기다림 말풍선 위끝·이름표
// 아래끝도 사무실 영역(앱 창 − 제목 띠 32) 안. `OVERLAY_REACH`가 오버레이 값과 맞는지도 본다.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bubbleBoxHeight } from "./bubble-layout.ts";
import type { CharacterFrame } from "./director.ts";
import { DESKS, REST_SLOTS, ZONE_SLOTS, type Point } from "./office-layout.ts";
import { WAYPOINTS } from "./office-paths.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { ICON_CSS_PIXEL, ROLE_ICON_BIG_CSS_PIXEL } from "./overlay-icon.ts";
import { labelBoxHeight } from "./overlay-label-fit.ts";
import { headPoint } from "./overlay-points.ts";
import { fitView, OVERLAY_REACH } from "./view-fit.ts";

let container: HTMLDivElement;
let overlay: Overlay;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  overlay = createOverlay(container, { measure: () => 120 });
});

afterEach(() => {
  overlay.destroy();
  container.remove();
});

/** 기다림(굵은 테두리·느낌표 — 위아래로 가장 큰 상자) 하나. */
function waiting(p: Point, seated: boolean): CharacterFrame {
  return {
    key: "a",
    x: p.x,
    y: p.y,
    pose: seated ? "sit-raise-hand" : "stand",
    icon: "alert",
    iconLift: 0,
    look: 0,
    deskId: seated ? 0 : null,
    zone: 0,
    monitor: null,
    bubble: "승인 기다림: Bash 실행",
    status: "waiting",
    label: "app",
    folder: "app",
    visible: true,
    roleIcon: "hammer",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
  };
}

function part(name: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[data-part="${name}"]`);
  if (el === null) throw new Error(`${name} 칸이 없다`);
  return el;
}

function translateY(el: HTMLElement): number {
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
    el.style.transform,
  );
  if (match === null) throw new Error(`transform 없음: ${el.style.transform}`);
  return Number(match[2]);
}

const SPOTS: readonly (readonly [Point, boolean])[] = [
  ...WAYPOINTS.nodes.map((p) => [p, false] as const),
  ...Object.values(ZONE_SLOTS)
    .flat()
    .map((p) => [p, false] as const),
  ...REST_SLOTS.map((slot) => [slot.point, false] as const),
  ...DESKS.map((desk) => [desk.seat, true] as const),
];

it("OVERLAY_REACH — 위는 기다림 말풍선(느낌표 자리 포함), 아래는 상태 테두리 이름표", () => {
  const fit = fitView(960, 576);
  const f = waiting({ x: 240, y: 150 }, false);
  overlay.update([f], fit);
  const bubbleTop = translateY(part("bubble")) - bubbleBoxHeight("waiting");
  expect(headPoint(f, fit).y - bubbleTop).toBe(OVERLAY_REACH.abovePx);
  expect(labelBoxHeight("waiting")).toBe(OVERLAY_REACH.belowPx);
});

describe.each([
  [960, 608],
  [480, 320],
  [1920, 1009],
  [1920, 420],
])("앱 창 %i×%i", (windowWidth, windowHeight) => {
  const width = windowWidth;
  const height = windowHeight - 32;
  const fit = fitView(width, height);

  it("어느 자리의 기다림 말풍선 위끝도 0 이상, 이름표·역할 칸 아래끝은 높이 이하", () => {
    for (const [spot, seated] of SPOTS) {
      overlay.update([waiting(spot, seated)], fit);
      const where = `${spot.x},${spot.y}`;
      const bubble = part("bubble");
      expect(bubble.hidden, where).toBe(false);
      expect(
        translateY(bubble) - bubbleBoxHeight("waiting"),
        where,
      ).toBeGreaterThanOrEqual(0);
      const label = part("label");
      if (!label.hidden) {
        expect(
          translateY(label) + labelBoxHeight("waiting"),
          where,
        ).toBeLessThanOrEqual(height);
      }
      // 보통·큰 창은 역할 아이콘이 커진다(설계 §4) — 작은 창만 ICON_CSS_PIXEL 그대로.
      const rolePx = fit.small ? ICON_CSS_PIXEL : ROLE_ICON_BIG_CSS_PIXEL;
      expect(translateY(part("role")) + 7 * rolePx, where).toBeLessThanOrEqual(
        height,
      );
    }
  });
});
