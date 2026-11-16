// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Activity, Status } from "@agent-office/shared/screen";
import { demoAll } from "./demo-all.ts";

const NOW = 1_700_000_000_000;

/**
 * 4단계부터의 `?demo=all` 완료 기준(docs/roadmap.md) — 2단계 상태
 * (waiting·done·failed·working의 각 활동)가 모두 어딘가에 있어야 한다.
 * z1-lead-b를 working→waiting으로 바꾼 커밋(807b44e)이 activity를
 * `delegate`로 남겨 뒀지만, waiting 행은 자세가 activity와 무관하게
 * 손 들기라 delegate 자세가 화면에서 사라졌었다 — 이 테스트가 그 회귀를 잡는다.
 */
const REQUIRED_WORKING_ACTIVITIES: readonly Activity[] = [
  "edit",
  "read",
  "execute",
  "search",
  "fetch",
  "delete",
  "send",
  "delegate",
  "think",
];

describe("demoAll", () => {
  const agents = demoAll(NOW);

  it("waiting·done·failed 상태가 모두 있다", () => {
    const statuses = new Set<Status>(agents.map((a) => a.status));
    expect(statuses.has("waiting")).toBe(true);
    expect(statuses.has("done")).toBe(true);
    expect(statuses.has("failed")).toBe(true);
  });

  it("working 행의 activity에 edit·read·execute·search·fetch·delete·send·delegate·think가 모두 있다", () => {
    const workingActivities = new Set<Activity>(
      agents
        .filter((a) => a.status === "working")
        .map((a) => a.activity)
        .filter((activity): activity is Activity => activity !== null),
    );
    for (const activity of REQUIRED_WORKING_ACTIVITIES) {
      expect(workingActivities.has(activity)).toBe(true);
    }
  });

  it("waiting 행은 activity가 없다 — 손 들기 자세는 activity와 무관하다", () => {
    const waitingWithActivity = agents.filter(
      (a) => a.status === "waiting" && a.activity !== null,
    );
    expect(waitingWithActivity).toEqual([]);
  });
});
