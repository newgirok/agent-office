import { describe, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { footPoint, headPoint } from "./overlay-points.ts";
import { fitView, worldOf } from "./view-fit.ts";
import {
  DESK_SEAT_HEIGHT,
  HEAD_HEIGHT_SEATED,
  HEAD_HEIGHT_STANDING,
  SOFA_SEAT_HEIGHT,
} from "./world-heights.ts";

function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 100,
    y: 90,
    pose: "stand",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: null,
    zone: null,
    monitor: null,
    bubble: "",
    status: "working",
    label: "app",
    folder: "app",
    visible: true,
    roleIcon: "ring",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}

const fit = fitView(960, 576);

function isInteger(p: { x: number; y: number }): boolean {
  return Number.isInteger(p.x) && Number.isInteger(p.y);
}

describe("overlay-points — 3D 기준점을 정수 CSS px로", () => {
  it("같은 자리에서 머리 위 점은 발 점보다 위(y 작음), x는 같다", () => {
    const f = frame();
    expect(headPoint(f, fit).y).toBeLessThan(footPoint(f, fit).y);
    expect(headPoint(f, fit).x).toBe(footPoint(f, fit).x);
  });

  // 앉은 머리가 선 머리보다 높다 — 좌판(0.79)이 캐릭터 키(1.5)의 반을 넘어 앉으면 발이
  // 뜨는 인형 비율이라(world-heights.ts). 자세마다 실제 머리 높이를 투영하는지 본다.
  it("자세마다 머리 높이 — 선·걷기 1.5, 책상 의자 HEAD_HEIGHT_SEATED, 소파는 좌판 차만큼 낮게", () => {
    const at = (height: number) => {
      const p = fit.project(worldOf(frame(), height));
      return { x: Math.round(p.x), y: Math.round(p.y) };
    };
    const sofa = SOFA_SEAT_HEIGHT + HEAD_HEIGHT_SEATED - DESK_SEAT_HEIGHT;
    expect(headPoint(frame({ pose: "stand" }), fit)).toEqual(
      at(HEAD_HEIGHT_STANDING),
    );
    expect(headPoint(frame({ pose: "walk-left" }), fit)).toEqual(
      at(HEAD_HEIGHT_STANDING),
    );
    expect(headPoint(frame({ pose: "sit-type" }), fit)).toEqual(
      at(HEAD_HEIGHT_SEATED),
    );
    expect(headPoint(frame({ pose: "sofa-rest" }), fit)).toEqual(at(sofa));
  });

  it("결과가 모두 정수", () => {
    for (const [w, h] of [
      [960, 576],
      [487, 301],
      [1920, 977],
    ] as const) {
      const f = fitView(w, h);
      const c = frame({ x: 123.4, y: 77.7 });
      expect(isInteger(headPoint(c, f))).toBe(true);
      expect(isInteger(footPoint(c, f))).toBe(true);
    }
  });
});
