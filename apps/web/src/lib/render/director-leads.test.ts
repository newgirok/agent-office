/**
 * 감독 — 같은 구역 리드 둘 이름표(Task 14, `lead-label.ts`). 자리 배정·틱은
 * `director.ts`가 맡고, 라벨 값만 확인한다.
 */

import { describe, expect, it } from "vitest";
import { createDirector } from "./director.ts";
import { agent, frameOf, tickUntil } from "./director-test-kit.ts";

describe("createDirector — 리드 이름표(Task 14)", () => {
  it("같은 folder의 메인 둘 — 브랜치 꼬리로 구분, labelFallback은 팀장 순번", () => {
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
    expect(frameOf(frames, "s1").labelFallback).toBe("팀장 1");
    expect(frameOf(frames, "s2").label).toBe("office-3d");
    expect(frameOf(frames, "s2").labelFallback).toBe("팀장 2");
  });

  it("메인이 하나뿐이면 그대로 '팀장' — labelFallback은 null", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", { sessionId: "s1", folder: "app", branch: "main" }),
    ]);
    const frames = director.tick(0);
    expect(frameOf(frames, "s1").label).toBe("팀장");
    expect(frameOf(frames, "s1").labelFallback).toBeNull();
  });

  it("리드 하나가 걸어 나가는 중에도 둘 다 브랜치 꼬리 이름표를 유지하고, 퇴장이 끝나면 남은 하나는 '팀장'으로 돌아간다", () => {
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
    expect(s2Frame.labelFallback).toBe("팀장 2");
    expect(frameOf(leaving, "s1").label).toBe("main");
    expect(frameOf(leaving, "s1").labelFallback).toBe("팀장 1");
    // 고치기 1회차(설계 §3.1) — deskId는 없어도(퇴장 중) zone은 남은 리드와 같다.
    expect(s2Frame.zone).not.toBeNull();
    expect(s2Frame.zone).toBe(frameOf(leaving, "s1").zone);

    // 문에 닿아 퇴장이 끝나면(cast에서 빠짐) 남은 리드는 '팀장'으로 돌아간다.
    const departed = tickUntil(director, 10, (frames) =>
      frames.every((f) => f.key !== "s2"),
    );
    expect(frameOf(departed.frames, "s1").label).toBe("팀장");
    expect(frameOf(departed.frames, "s1").labelFallback).toBeNull();
  });
});

describe("createDirector — 역할 표 밖 이름(Task B1, 설계 §3.2)", () => {
  it("역할 표에 없는 서브에이전트는 labelFallback에 앞 6글자(글자 묶음) + …", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", {
        sessionId: "s1",
        agentId: "a1",
        agentType: "custom-worker",
      }),
    ]);
    const frame = frameOf(director.tick(0), "s1");
    expect(frame.label).toBe("custom-worker");
    expect(frame.labelFallback).toBe("custom…");
  });

  it("역할 표 안 이름(reviewer 등)은 labelFallback이 null", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", { sessionId: "s1", agentId: "a1", agentType: "reviewer" }),
    ]);
    expect(frameOf(director.tick(0), "s1").labelFallback).toBeNull();
  });

  it("agentType이 없는 서브(그냥 '서브')는 labelFallback이 null", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([
      agent("s1", { sessionId: "s1", agentId: "a1", agentType: null }),
    ]);
    expect(frameOf(director.tick(0), "s1").labelFallback).toBeNull();
  });

  it("메인(리드)은 labelFallback이 null(같은 구역 둘 이상일 때만 lead-label.ts가 채운다)", () => {
    const director = createDirector({ now: 0, reducedMotion: false });
    director.setAgents([agent("s1", { sessionId: "s1" })]);
    expect(frameOf(director.tick(0), "s1").labelFallback).toBeNull();
  });
});
