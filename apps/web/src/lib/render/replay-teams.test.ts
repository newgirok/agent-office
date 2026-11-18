/**
 * 재생 — 팀 배정(설계 §3.1, Review Focus 2). 메인 둘(다른 worktree·브랜치)과
 * 그 서브들이 한 팀 구역에 앉고, 메인보다 먼저 온 서브는 메인 팀이 정해질 때
 * 한 번만 옮긴다.
 */

import { describe, expect, it } from "vitest";
import { agent } from "./director-test-kit.ts";
import { DESKS } from "./office-layout.ts";
import { frameAt, replay, snapshot, upsert } from "./replay-kit.ts";

const TEAM = "agent-office";
const END = 15_000;

describe("재생 — 팀 배정", () => {
  it("메인 둘 + 서브들이 한 구역에, 메인보다 먼저 온 서브는 메인 팀으로 한 번만 옮긴다", () => {
    const s1 = agent("s1", { sessionId: "s1", folder: TEAM, branch: "b1" });
    const s2 = agent("s2", { sessionId: "s2", folder: TEAM, branch: "b2" });
    const s1a1 = agent("s1:a1", {
      sessionId: "s1",
      agentId: "a1",
      agentType: "general-purpose",
    });
    const s1a2 = agent("s1:a2", {
      sessionId: "s1",
      agentId: "a2",
      agentType: "superpowers:code-reviewer",
    });
    const s2a3 = agent("s2:a3", {
      sessionId: "s2",
      agentId: "a3",
      agentType: "Explore",
    });
    const s3 = agent("s3", { sessionId: "s3", folder: "other-app" });
    const s4a9 = agent("s4:a9", {
      sessionId: "s4",
      agentId: "a9",
      agentType: "general-purpose",
      folder: "web",
    });
    const s4 = agent("s4", { sessionId: "s4", folder: "third-app" });

    const samples = replay(
      [
        snapshot(s1),
        upsert(10, s2),
        upsert(20, s1a1),
        upsert(30, s1a2),
        upsert(40, s2a3),
        upsert(50, s3),
        upsert(60, s4a9),
        upsert(70, s4),
      ],
      END,
    );

    const zone0Head = DESKS[0]?.seat;
    const s1Frame = frameAt(samples, "s1", END);
    expect(s1Frame.x).toBe(zone0Head?.x);
    expect(s1Frame.y).toBe(zone0Head?.y);
    // 같은 구역 리드 둘(s1·s2)은 브랜치 꼬리로 구분한다(Task 14 lead-label.ts).
    expect(s1Frame.label).toBe("b1");

    for (const [key, label] of [
      ["s2", "b2"],
      ["s1:a1", "개발자"],
      ["s1:a2", "리뷰어"],
      ["s2:a3", "조사원"],
    ] as const) {
      const frame = frameAt(samples, key, END);
      expect(frame.label).toBe(label);
      const deskId = frame.deskId;
      expect(deskId).not.toBeNull();
      expect(Math.floor((deskId ?? -1) / 6)).toBe(0);
      expect(deskId).not.toBe(0);
    }

    const zone1Head = DESKS[6]?.seat;
    const s3Frame = frameAt(samples, "s3", END);
    expect(s3Frame.x).toBe(zone1Head?.x);
    expect(s3Frame.y).toBe(zone1Head?.y);

    // 임시 팀 web이 비어(a9가 third-app으로 옮겨) 구역 2가 third-app이 된다.
    const zone2Head = DESKS[12]?.seat;
    const s4Frame = frameAt(samples, "s4", END);
    expect(s4Frame.x).toBe(zone2Head?.x);
    expect(s4Frame.y).toBe(zone2Head?.y);

    const zone2Member1 = DESKS[13]?.seat;
    const s4a9Frame = frameAt(samples, "s4:a9", END);
    expect(s4a9Frame.x).toBe(zone2Member1?.x);
    expect(s4a9Frame.y).toBe(zone2Member1?.y);
  });
});
