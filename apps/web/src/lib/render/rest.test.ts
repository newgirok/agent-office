import { describe, expect, it } from "vitest";
import { agent } from "./director-test-kit.ts";
import { REST_AFTER_MS, createRestSlots, wantsRest } from "./rest.ts";

const WALL = 1_000_000;

describe("wantsRest — 설계 §3.7", () => {
  it("메인 done — 10분 지나면 true, 1ms 모자라면 false", () => {
    expect(
      wantsRest(
        agent("a", { status: "done", updatedAt: WALL - REST_AFTER_MS }),
        WALL,
      ),
    ).toBe(true);
    expect(
      wantsRest(
        agent("a", {
          status: "done",
          updatedAt: WALL - (REST_AFTER_MS - 1),
        }),
        WALL,
      ),
    ).toBe(false);
  });

  it("메인 idle도 10분 지나면 true", () => {
    expect(
      wantsRest(
        agent("a", { status: "idle", updatedAt: WALL - REST_AFTER_MS }),
        WALL,
      ),
    ).toBe(true);
  });

  it("working·waiting·failed는 아무리 조용해도 false", () => {
    for (const status of ["working", "waiting", "failed"] as const) {
      expect(wantsRest(agent("a", { status, updatedAt: 0 }), WALL)).toBe(false);
    }
  });

  it("서브에이전트는 메인이 아니라 false", () => {
    expect(
      wantsRest(
        agent("a:x", {
          agentId: "x",
          agentType: "general-purpose",
          status: "done",
          updatedAt: 0,
        }),
        WALL,
      ),
    ).toBe(false);
  });

  it("updatedAt이 미래(시계 조정)면 쉬지 않는다(Review Focus 4)", () => {
    expect(
      wantsRest(agent("a", { status: "done", updatedAt: WALL + 5000 }), WALL),
    ).toBe(false);
  });
});

describe("createRestSlots — 설계 §3.7", () => {
  it("4칸에 5명 sync — 칸 0~3, 다섯째는 null", () => {
    const slots = createRestSlots(4);
    slots.sync(["a", "b", "c", "d", "e"]);
    expect(["a", "b", "c", "d"].map((key) => slots.slotOf(key))).toEqual([
      0, 1, 2, 3,
    ]);
    expect(slots.slotOf("e")).toBeNull();
  });

  it("셋째를 빼고 다시 sync하면 그 칸이 다섯째에게, 받은 칸은 순서가 바뀌어도 그대로", () => {
    const slots = createRestSlots(4);
    slots.sync(["a", "b", "c", "d", "e"]);
    slots.sync(["e", "d", "b", "a"]); // c가 빠지고 순서도 뒤섞인다.
    expect(slots.slotOf("a")).toBe(0);
    expect(slots.slotOf("b")).toBe(1);
    expect(slots.slotOf("c")).toBeNull();
    expect(slots.slotOf("d")).toBe(3);
    expect(slots.slotOf("e")).toBe(2);
  });

  it("release로 칸을 직접 놓을 수 있다", () => {
    const slots = createRestSlots(4);
    slots.sync(["a"]);
    slots.release("a");
    expect(slots.slotOf("a")).toBeNull();
  });
});
