/**
 * 감독 — 같은 구역 리드 둘 이름표(Task 14, `lead-label.ts`). 자리 배정·틱은
 * `director.ts`가 맡고, 라벨 값만 확인한다.
 */

import { describe, expect, it } from "vitest";
import { createDirector } from "./director.ts";
import { agent, frameOf } from "./director-test-kit.ts";

describe("createDirector — 리드 이름표(Task 14)", () => {
  it("같은 folder의 메인 둘 — 브랜치 꼬리로 구분, labelFallback은 리드 순번", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", { sessionId: "s1", folder: "app", branch: "main" }),
      agent("s2", {
        sessionId: "s2",
        folder: "app",
        branch: "stage-5/office-3d",
      }),
    ]);
    const frames = director.tick(0);
    expect(frameOf(frames, "s1").label).toBe("main");
    expect(frameOf(frames, "s1").labelFallback).toBe("리드 1");
    expect(frameOf(frames, "s2").label).toBe("office-3d");
    expect(frameOf(frames, "s2").labelFallback).toBe("리드 2");
  });

  it("메인이 하나뿐이면 그대로 '리드' — labelFallback은 null", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", { sessionId: "s1", folder: "app", branch: "main" }),
    ]);
    const frames = director.tick(0);
    expect(frameOf(frames, "s1").label).toBe("리드");
    expect(frameOf(frames, "s1").labelFallback).toBeNull();
  });
});
