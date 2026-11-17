/**
 * 감독 — 같은 구역 리드 둘 이름표(Task 14, `lead-label.ts`). 자리 배정·틱은
 * `director.ts`가 맡고, 라벨 값만 확인한다.
 */

import { describe, expect, it } from "vitest";
import { createDirector } from "./director.ts";
import { agent, frameOf, tickUntil } from "./director-test-kit.ts";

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

  it("리드 하나가 걸어 나가는 중에도 둘 다 브랜치 꼬리 이름표를 유지하고, 퇴장이 끝나면 남은 하나는 '리드'로 돌아간다", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", { sessionId: "s1", folder: "app", branch: "main" }),
      agent("s2", {
        sessionId: "s2",
        folder: "app",
        branch: "stage-5/office-3d",
      }),
    ]);
    const seated = director.tick(0);
    expect(frameOf(seated, "s1").label).toBe("main");
    expect(frameOf(seated, "s2").label).toBe("office-3d");

    // s2가 서버 목록에서 사라진다 — 걸어 나가는 중이 된다(책상 자리 없음).
    director.setAgents([
      agent("s1", { sessionId: "s1", folder: "app", branch: "main" }),
    ]);
    const leaving = director.tick(10);
    const s2Frame = frameOf(leaving, "s2");
    expect(s2Frame.leaving).toBe(true);
    expect(s2Frame.deskId).toBeNull();
    expect(s2Frame.label).toBe("office-3d");
    expect(s2Frame.labelFallback).toBe("리드 2");
    expect(frameOf(leaving, "s1").label).toBe("main");
    expect(frameOf(leaving, "s1").labelFallback).toBe("리드 1");

    // 문에 닿아 퇴장이 끝나면(cast에서 빠짐) 남은 리드는 '리드'로 돌아간다.
    const departed = tickUntil(director, 10, (frames) =>
      frames.every((f) => f.key !== "s2"),
    );
    expect(frameOf(departed.frames, "s1").label).toBe("리드");
    expect(frameOf(departed.frames, "s1").labelFallback).toBeNull();
  });
});
