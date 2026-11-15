// @vitest-environment node
import { describe, expect, it } from "vitest";
import type {
  Activity,
  AgentView,
  Status,
} from "@agent-office/shared/screen";
import { demoAll } from "./demo-all.ts";
import { DEMO_CYCLE_LENGTH, demoCycleAt } from "./demo-cycle.ts";
import { createDemoStore } from "./demo-store.ts";
import { toScreenMessage } from "./screen-message-guard.ts";

const NOW = 1_700_000_000_000;

/** 설계 §5.1 표의 14줄, 표에 적힌 순서 그대로(상태, 활동) — 메인 캐릭터만. */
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

function mainOf(agents: readonly AgentView[]): AgentView {
  const main = agents.find((a) => a.agentId === null);
  if (main === undefined) throw new Error("메인 캐릭터가 없다");
  return main;
}

describe("demoAll·demoCycleAt", () => {
  it("toScreenMessage 가드를 원소 손실 없이 통과한다", () => {
    const agents = demoAll(NOW);
    const msg = toScreenMessage({ type: "snapshot", agents: [...agents] });
    expect(msg).not.toBeNull();
    expect(msg?.type === "snapshot" ? msg.agents.length : -1).toBe(
      agents.length,
    );
  });

  it("DEMO_CYCLE_LENGTH는 14 — 메인 순환이 예전 순서 그대로다", () => {
    expect(DEMO_CYCLE_LENGTH).toBe(14);
    const mains = Array.from({ length: DEMO_CYCLE_LENGTH }, (_, i) =>
      mainOf(demoCycleAt(i, NOW)),
    );
    expect(mains.map((m) => [m.status, m.activity])).toEqual(TABLE_5_1_ORDER);
    expect(new Set(mains.map((m) => m.key)).size).toBe(1);
  });
});

describe("createDemoStore", () => {
  it("all 모드는 타이머를 쓰지 않는다", () => {
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("all", {
      now: () => NOW,
      schedule: (fn, ms) => {
        calls.push({ fn, ms });
        return () => {};
      },
    });
    store.subscribe(() => {});
    expect(store.getSnapshot().agents).toEqual(demoAll(NOW));
    expect(calls).toHaveLength(0);
  });

  it("cycle 모드는 구독 전에도 index 0을 스냅샷으로 바로 보여 준다", () => {
    const store = createDemoStore("cycle", {
      now: () => NOW,
      schedule: () => () => {},
    });
    expect(store.getSnapshot().agents).toEqual(demoCycleAt(0, NOW));
  });

  it("cycle 모드는 구독해야 타이머를 걸고, 가짜 타이머를 한 번 돌리면 index 1로 바뀐다", () => {
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("cycle", {
      now: () => NOW,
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

    expect(store.getSnapshot().agents).toEqual(demoCycleAt(1, NOW));
    // 다음 틱을 위해 다시 schedule을 걸어 둔다.
    expect(calls).toHaveLength(2);
  });

  it("periodMs 기본값은 8000이다(걷기 1.5배로도 약 6.7초 + 최소 표시 600ms가 들어갈 만큼)", () => {
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("cycle", {
      schedule: (fn, ms) => {
        calls.push({ fn, ms });
        return () => {};
      },
    });
    store.subscribe(() => {});
    expect(calls[0]?.ms).toBe(8000);
  });

  it("now를 주입하면 updatedAt이 그 값 기준이고, 다시 읽을 때마다 반영된다", () => {
    let wall = NOW;
    const calls: Array<{ fn: () => void; ms: number }> = [];
    const store = createDemoStore("cycle", {
      now: () => wall,
      schedule: (fn, ms) => {
        calls.push({ fn, ms });
        return () => {};
      },
    });
    const first = mainOf(store.getSnapshot().agents);
    expect(first.updatedAt).toBe(NOW);

    store.subscribe(() => {});
    wall = NOW + 8000;
    calls[0]?.fn();

    const second = mainOf(store.getSnapshot().agents);
    expect(second.updatedAt).toBe(NOW + 8000);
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
    const store = createDemoStore("cycle", { schedule, now: () => NOW });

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
