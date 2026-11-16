import { describe, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { ZONE_COUNT } from "./office-layout.ts";
import {
  footPoint,
  headPoint,
  signPoint,
  teamOverflowPoint,
  zoneOverflowPoint,
} from "./overlay-points.ts";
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
    monitor: null,
    bubble: "",
    status: "working",
    label: "app",
    visible: true,
    roleIcon: "ring",
    lead: false,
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
      expect(isInteger(teamOverflowPoint(f))).toBe(true);
      for (let z = 0; z < ZONE_COUNT; z += 1) {
        const sign = signPoint(z, f);
        const overflow = zoneOverflowPoint(z, f);
        expect(sign !== null && isInteger(sign)).toBe(true);
        expect(overflow !== null && isInteger(overflow)).toBe(true);
      }
    }
  });

  it("구역 4개의 팻말 점은 서로 다르고 캔버스 안", () => {
    const points = Array.from({ length: ZONE_COUNT }, (_, z) =>
      signPoint(z, fit),
    );
    const keys = new Set(points.map((p) => `${p?.x},${p?.y}`));
    expect(keys.size).toBe(ZONE_COUNT);
    for (const p of points) {
      expect(p).not.toBeNull();
      if (p === null) continue;
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(fit.cssWidth);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(fit.cssHeight);
    }
  });

  it("모르는 구역은 null", () => {
    expect(signPoint(9, fit)).toBeNull();
    expect(zoneOverflowPoint(9, fit)).toBeNull();
    expect(signPoint(-1, fit)).toBeNull();
  });

  it("+N팀 점은 캔버스 안", () => {
    const team = teamOverflowPoint(fit);
    expect(team.x).toBeGreaterThan(0);
    expect(team.x).toBeLessThan(fit.cssWidth);
    expect(team.y).toBeGreaterThan(0);
    expect(team.y).toBeLessThan(fit.cssHeight);
  });
});
