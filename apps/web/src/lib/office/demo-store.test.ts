// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Activity, Status } from "@agent-office/shared/screen";
import { createDemoStore, DEMO_ALL, DEMO_CYCLE } from "./demo-store.ts";
import { toScreenMessage } from "./screen-message-guard.ts";

/** 설계 §5.1 표의 14줄, 표에 적힌 순서 그대로(상태, 활동). */
const TABLE_5_1_ORDER: ReadonlyArray<readonly [Status, Activity | null]> = [
  ["waiting", null],
  ["done", null],
  ["idle", null],
  ["failed", null],
  ["working", "think"],
  ["working", "read"],
  ["working", "edit"],
  ["working", "execute"],
  ["working", "search"],
  ["working", "fetch"],
  ["working", "delete"],
  ["working", "send"],
  ["working", "delegate"],
  ["working", "other"],
];

describe("DEMO_ALL", () => {
  it("toScreenMessage 가드를 원소 손실 없이 통과한다", () => {
    const msg = toScreenMessage({ type: "snapshot", agents: DEMO_ALL });
    expect(msg).not.toBeNull();
    expect(msg?.type).toBe("snapshot");
    expect(msg?.type === "snapshot" ? msg.agents.length : -1).toBe(
      DEMO_ALL.length,
    );
  });

  it("메인 6명 + 서브 5명, 서브는 메인 하나의 sessionId를 공유하되 agentId·agentType은 서로 다르다", () => {
    const mains = DEMO_ALL.filter((a) => a.agentId === null);
    const subs = DEMO_ALL.filter((a) => a.agentId !== null);
    expect(mains).toHaveLength(6);
    expect(subs).toHaveLength(5);

    const subSessionIds = new Set(subs.map((a) => a.sessionId));
    expect(subSessionIds.size).toBe(1);
    expect(mains.map((a) => a.sessionId)).toContain([...subSessionIds][0]);

    expect(new Set(subs.map((a) => a.agentId)).size).toBe(5);
    expect(new Set(subs.map((a) => a.agentType)).size).toBe(5);
  });
});

describe("DEMO_CYCLE", () => {
  it("설계 §5.1 표의 14가지 (상태, 활동) 조합을 표 순서로 모두 담는다", () => {
    expect(DEMO_CYCLE.map((a) => [a.status, a.activity])).toEqual(
      TABLE_5_1_ORDER,
    );
  });

  it("모두 같은 캐릭터(같은 key)다", () => {
    expect(new Set(DEMO_CYCLE.map((a) => a.key)).size).toBe(1);
  });
});

describe("createDemoStore", () => {
  it("all 모드는 DEMO_ALL을 고정해 보여 주고 타이머를 쓰지 않는다", () => {
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("all", {
      schedule: (fn, ms) => {
        calls.push({ fn, ms });
        return () => {};
      },
    });
    store.subscribe(() => {});
    expect(store.getSnapshot()).toEqual({
      connection: "open",
      agents: DEMO_ALL,
    });
    expect(calls).toHaveLength(0);
  });

  it("cycle 모드는 구독 전에도 첫 상태를 스냅샷으로 바로 보여 준다", () => {
    const store = createDemoStore("cycle", {
      schedule: () => () => {},
    });
    expect(store.getSnapshot()).toEqual({
      connection: "open",
      agents: [DEMO_CYCLE[0]],
    });
  });

  it("cycle 모드는 구독해야 타이머를 걸고, 가짜 타이머를 한 번 돌리면 유일한 행이 다음 상태로 바뀐다", () => {
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("cycle", {
      schedule: (fn, ms) => {
        calls.push({ fn, ms });
        return () => {};
      },
      periodMs: 1234,
    });
    expect(calls).toHaveLength(0);

    store.subscribe(() => {});
    expect(calls).toHaveLength(1);
    expect(calls[0]?.ms).toBe(1234);

    calls[0]?.fn();

    expect(store.getSnapshot()).toEqual({
      connection: "open",
      agents: [DEMO_CYCLE[1]],
    });
    // 다음 틱을 위해 다시 schedule을 걸어 둔다.
    expect(calls).toHaveLength(2);
  });

  it("periodMs 기본값은 6000이다(걷기 + 최소 표시 600ms가 들어갈 만큼)", () => {
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("cycle", {
      schedule: (fn, ms) => {
        calls.push({ fn, ms });
        return () => {};
      },
    });
    store.subscribe(() => {});
    expect(calls[0]?.ms).toBe(6000);
  });

  it("마지막 구독 해제 때 예약을 취소하고, 다시 구독하면 다시 건다(좀비 타이머 방지)", () => {
    const calls: Array<{ fn: () => void; ms: number; cancelled: boolean }> = [];
    const schedule = (fn: () => void, ms: number): (() => void) => {
      const entry = { fn, ms, cancelled: false };
      calls.push(entry);
      return () => {
        entry.cancelled = true;
      };
    };
    const store = createDemoStore("cycle", { schedule });

    const unsubscribe = store.subscribe(() => {});
    expect(calls).toHaveLength(1);
    expect(calls[0]?.cancelled).toBe(false);

    unsubscribe();
    expect(calls[0]?.cancelled).toBe(true);
    expect(calls).toHaveLength(1);

    store.subscribe(() => {});
    expect(calls).toHaveLength(2);
    expect(calls[1]?.cancelled).toBe(false);
  });
});
