import { describe, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared";
import { createNotifyDecider } from "./notify-decider.ts";

const ON: { notifyWaiting: true; notifyDone: true } = {
  notifyWaiting: true,
  notifyDone: true,
};

function agent(
  key: string,
  status: AgentView["status"],
  overrides: Partial<AgentView> = {},
): AgentView {
  return {
    key,
    sessionId: "s1",
    agentId: null,
    agentType: null,
    folder: "repo",
    branch: null,
    status,
    waitingReason: null,
    activity: null,
    bubble: "",
    updatedAt: 0,
    latencyMs: null,
    ...overrides,
  };
}

describe("createNotifyDecider", () => {
  it("첫 호출은 기준선만 — 이미 waiting이어도 알리지 않는다", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    expect(decider.next([agent("a", "waiting")], 0, ON)).toEqual([]);
  });

  it("waiting이 아니다가 waiting이 되면 알림 1개", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, ON);
    const decisions = decider.next([agent("a", "waiting")], 1000, ON);
    expect(decisions).toEqual([
      {
        keys: ["a"],
        kind: "waiting",
        title: "에이전트 사무실",
        body: "기다리는 에이전트가 있어요",
      },
    ]);
  });

  it("같은 호출에서 여러 key가 동시에 waiting이 되면 하나로 묶는다", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working"), agent("b", "working")], 0, ON);
    const decisions = decider.next(
      [agent("a", "waiting"), agent("b", "waiting")],
      1000,
      ON,
    );
    expect(decisions).toEqual([
      {
        keys: ["a", "b"],
        kind: "waiting",
        title: "에이전트 사무실",
        body: "기다리는 에이전트가 2명 있어요",
      },
    ]);
  });

  it("같은 key가 쿨다운(15초) 안에 다시 기다리면 생략, 지나면 다시 알림", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, ON); // 기준선
    decider.next([agent("a", "waiting")], 1000, ON); // 알림 1개 (t=1000)
    decider.next([agent("a", "working")], 6000, ON);
    expect(decider.next([agent("a", "waiting")], 11000, ON)).toEqual([]); // 10초 뒤, 쿨다운 안
    decider.next([agent("a", "working")], 16000, ON);
    const decisions = decider.next([agent("a", "waiting")], 17000, ON); // 16초 뒤, 쿨다운 지남
    expect(decisions).toHaveLength(1);
    expect(decisions[0]?.keys).toEqual(["a"]);
  });

  it("notifyWaiting이 꺼져 있으면 전환해도 알리지 않는다", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, {
      notifyWaiting: false,
      notifyDone: true,
    });
    const decisions = decider.next([agent("a", "waiting")], 1000, {
      notifyWaiting: false,
      notifyDone: true,
    });
    expect(decisions).toEqual([]);
  });

  it("done 전환은 notifyDone이 꺼지면 생략, 켜지면 고정 문구 알림", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, {
      notifyWaiting: true,
      notifyDone: false,
    });
    expect(
      decider.next([agent("a", "done")], 1000, {
        notifyWaiting: true,
        notifyDone: false,
      }),
    ).toEqual([]);

    const decider2 = createNotifyDecider({ cooldownMs: 15000 });
    decider2.next([agent("a", "working")], 0, ON);
    expect(decider2.next([agent("a", "done")], 1000, ON)).toEqual([
      {
        keys: ["a"],
        kind: "done",
        title: "에이전트 사무실",
        body: "에이전트가 일을 마쳤어요",
      },
    ]);
  });

  it("key가 사라졌다가 다시 오면 새 key처럼 — 쿨다운 안이어도 알린다", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, ON);
    decider.next([agent("a", "waiting")], 1000, ON); // 알림, t=1000
    decider.next([], 2000, ON); // 사라짐 — 기록 지움
    decider.next([agent("a", "working")], 2500, ON); // 다시 등장(working)
    const decisions = decider.next([agent("a", "waiting")], 3000, ON); // 쿨다운(15초) 안이지만 새 key처럼
    expect(decisions).toEqual([
      {
        keys: ["a"],
        kind: "waiting",
        title: "에이전트 사무실",
        body: "기다리는 에이전트가 있어요",
      },
    ]);
  });

  it("쿨다운에 걸린 key만 새로 waiting이면 알림이 없다", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, ON);
    decider.next([agent("a", "waiting")], 1000, ON); // 알림, t=1000
    decider.next([agent("a", "working")], 2000, ON);
    expect(decider.next([agent("a", "waiting")], 5000, ON)).toEqual([]); // 4초 뒤, 쿨다운 안
  });

  it("쿨다운은 종류별 — waiting 알림 직후(5초 안) done이 되면 done 알림 1개", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working")], 0, ON);
    decider.next([agent("a", "waiting")], 1000, ON); // waiting 알림, t=1000
    expect(decider.next([agent("a", "done")], 5000, ON)).toEqual([
      {
        keys: ["a"],
        kind: "done",
        title: "에이전트 사무실",
        body: "에이전트가 일을 마쳤어요",
      },
    ]);
  });

  it("쿨다운에 걸린 key는 빼고, 나머지만 묶어 하나만 알린다(개수는 전체 waiting 수)", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    decider.next([agent("a", "working"), agent("b", "working")], 0, ON);
    decider.next([agent("a", "waiting"), agent("b", "working")], 1000, ON); // a 알림, t=1000
    decider.next([agent("a", "working"), agent("b", "working")], 2000, ON);
    const decisions = decider.next(
      [agent("a", "waiting"), agent("b", "waiting")],
      5000,
      ON,
    ); // a는 쿨다운(4초), b는 새 전환
    expect(decisions).toEqual([
      {
        keys: ["b"],
        kind: "waiting",
        title: "에이전트 사무실",
        body: "기다리는 에이전트가 2명 있어요",
      },
    ]);
  });

  it("본문·제목에 폴더 이름·말풍선 글이 들어가지 않는다", () => {
    const decider = createNotifyDecider({ cooldownMs: 15000 });
    const secretFolder = "C:/users/비밀-프로젝트-XJ91";
    const secretBubble = "아주 특이한 말풍선 문구 QWZXKV";
    decider.next(
      [agent("a", "working", { folder: secretFolder, bubble: secretBubble })],
      0,
      ON,
    );
    const decisions = decider.next(
      [agent("a", "waiting", { folder: secretFolder, bubble: secretBubble })],
      1000,
      ON,
    );
    for (const decision of decisions) {
      expect(decision.title).not.toContain(secretFolder);
      expect(decision.title).not.toContain(secretBubble);
      expect(decision.body).not.toContain(secretFolder);
      expect(decision.body).not.toContain(secretBubble);
    }
    expect(decisions.length).toBeGreaterThan(0);
  });
});
