/**
 * 재생 테스트 — 설계 §9. 실제 세션 모양의 `ScreenMessage` 열(시각 포함)을
 * 가짜 소켓으로 스토어에 넣고, 스토어가 바뀔 때마다 감독에 넘기며 가짜
 * 시계로 tick해 시각별 자세·자리·말풍선을 렌더러 없이 확인한다.
 */

import { describe, expect, it } from "vitest";
import { agent, at } from "./director-test-kit.ts";
import { DESKS, DOOR, ZONE_SLOTS } from "./office-layout.ts";
import {
  frameAt,
  poseRuns,
  replay,
  snapshot,
  span,
  upsert,
} from "./replay-kit.ts";

const SEAT_0 = DESKS[0]?.seat ?? DOOR;
const SEAT_1 = DESKS[1]?.seat ?? DOOR;
const main = agent("s", { folder: "office", activity: "think" });

describe("재생 — 1단계 재현 순서", () => {
  it("질문 → Esc → 끝남: 손 들기가 600ms 보인 뒤 기대앉기", () => {
    const waiting = {
      status: "waiting",
      waitingReason: "question",
      activity: null,
    } as const;
    const samples = replay(
      [
        snapshot(main),
        upsert(1000, { ...main, ...waiting, bubble: "질문: 어느 쪽?" }),
        upsert(1200, { ...main, status: "done", bubble: "끝남" }),
      ],
      2500,
    );
    const asked = frameAt(samples, "s", 1000);
    expect(asked.pose).toBe("sit-raise-hand");
    expect(asked.icon).toBe("alert");
    expect(asked.bubble).toBe("질문: 어느 쪽?");
    expect(frameAt(samples, "s", 1575).pose).toBe("sit-raise-hand");
    const done = frameAt(samples, "s", 1600);
    expect(done.pose).toBe("sit-lean-mug");
    expect(done.bubble).toBe("끝남");
    expect(poseRuns(samples, "s")).toEqual([
      "sit-think",
      "sit-raise-hand",
      "sit-lean-mug",
    ]);
  });

  it("빠른 읽기 연속: 첫 모습을 600ms 보이고 중간을 건너 마지막 edit", () => {
    const idle = { ...main, status: "idle", activity: null } as const;
    const samples = replay(
      [
        snapshot(idle),
        upsert(1000, { ...main, activity: "read" }),
        upsert(1050, { ...main, activity: "think" }),
        upsert(1100, { ...main, activity: "read" }),
        upsert(1150, { ...main, activity: "edit" }),
      ],
      2500,
    );
    expect(frameAt(samples, "s", 1575).pose).toBe("sit-read");
    expect(frameAt(samples, "s", 1600).pose).toBe("sit-type");
    expect(poseRuns(samples, "s")).toEqual([
      "sit-lean",
      "sit-read",
      "sit-type",
    ]);
  });

  it("검색 → 고치기: 자료실 도착 → 600ms → 책상 타이핑", () => {
    const samples = replay(
      [
        snapshot(main),
        upsert(1000, { ...main, activity: "search", bubble: "찾는 중" }),
        upsert(3500, { ...main, activity: "edit", bubble: "고치는 중" }),
      ],
      7000,
    );
    expect(poseRuns(samples, "s")).toEqual([
      "sit-think",
      "walk",
      "stand-shelf",
      "walk",
      "sit-type",
    ]);
    const shelf = span(samples, "s", "stand-shelf");
    expect(shelf.to - shelf.from).toBeGreaterThanOrEqual(600);
    const atShelf = frameAt(samples, "s", shelf.from);
    expect(at(atShelf)).toEqual(ZONE_SLOTS.library[0]);
    expect(atShelf.bubble).toBe("찾는 중");
    const typing = frameAt(samples, "s", 7000);
    expect(at(typing)).toEqual(SEAT_0);
    expect(typing.bubble).toBe("고치는 중");
  });

  it("서브에이전트 부르기: 메인 delegate → 서브가 회의실을 거쳐 책상으로", () => {
    const sub = agent("s:r", {
      sessionId: "s",
      agentId: "r",
      agentType: "reviewer",
      activity: "read",
    });
    const samples = replay(
      [
        snapshot(main),
        upsert(1000, { ...main, activity: "delegate", bubble: "맡기는 중" }),
        upsert(5500, sub),
      ],
      // 7단계 쐐기형 섬(설계 §3.6) — 회의실에서 리드 옆 자리(가까운 열 위)까지 길이 약 48px
      // 늘어 걷기가 0.7초 길다.
      13_000,
    );
    expect(poseRuns(samples, "s")).toEqual([
      "sit-think",
      "walk",
      "stand-gesture",
    ]);
    expect(poseRuns(samples, "s:r")).toEqual([
      "walk",
      "stand",
      "walk",
      "sit-read",
    ]);
    const guide = span(samples, "s:r", "stand");
    expect(guide.to - guide.from).toBeGreaterThanOrEqual(600);
    expect(at(frameAt(samples, "s:r", guide.from))).toEqual(
      ZONE_SLOTS.meeting[1],
    );
    const seated = frameAt(samples, "s:r", 13_000);
    expect(at(seated)).toEqual(SEAT_1);
    expect(seated.label).toBe("리뷰어");
  });

  it("기다림이 걷는 중에 옴: 아이콘·말풍선은 즉시, 책상 도착 뒤 손 들기", () => {
    const samples = replay(
      [
        snapshot(main),
        upsert(1000, { ...main, activity: "search" }),
        upsert(1500, {
          ...main,
          status: "waiting",
          waitingReason: "permission",
          activity: null,
          bubble: "승인: Bash",
        }),
      ],
      4000,
    );
    const turned = frameAt(samples, "s", 1500);
    expect(turned.pose.startsWith("walk-")).toBe(true);
    expect(turned.icon).toBe("alert");
    expect(turned.bubble).toBe("승인: Bash");
    expect(poseRuns(samples, "s")).toEqual([
      "sit-think",
      "walk",
      "sit-raise-hand",
    ]);
    const raised = frameAt(samples, "s", 4000);
    expect(at(raised)).toEqual(SEAT_0);
    expect(raised.monitor).toBe("alert");
  });
});
