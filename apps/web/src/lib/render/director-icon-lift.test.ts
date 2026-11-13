import { describe, expect, it } from "vitest";
import { createDirector } from "./director.ts";
import { agent, frameOf } from "./director-test-kit.ts";

/** 첫 setAgents라 바로 자기 책상에 앉는다. */
function director(
  status: "waiting" | "done" | "failed",
  reducedMotion = false,
) {
  const d = createDirector({ now: 0, reducedMotion });
  d.setAgents([agent("a", { status })]);
  return d;
}

describe("아이콘 튐 — 기다림만 약 1Hz로 2px", () => {
  it("기다림 아이콘은 0~499ms 2px 위, 500~999ms 제자리, 다시 반복", () => {
    const d = director("waiting");
    expect(frameOf(d.tick(0), "a").icon).toBe("alert");
    const lifts = [0, 83, 499, 500, 583, 999, 1000, 1499].map(
      (now) => frameOf(d.tick(now), "a").iconLift,
    );
    expect(lifts).toEqual([2, 2, 2, 0, 0, 0, 2, 2]);
  });

  it("끝남·막힘 아이콘은 튀지 않는다", () => {
    for (const status of ["done", "failed"] as const) {
      const d = director(status);
      for (let now = 0; now <= 1200; now += 41) {
        expect(frameOf(d.tick(now), "a").iconLift).toBe(0);
      }
    }
  });

  it("reducedMotion이면 기다림 아이콘도 튀지 않는다", () => {
    const d = director("waiting", true);
    for (let now = 0; now <= 1200; now += 41) {
      expect(frameOf(d.tick(now), "a").iconLift).toBe(0);
    }
  });
});
