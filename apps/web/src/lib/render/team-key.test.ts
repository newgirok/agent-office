import { describe, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { EMPTY_TEAM_KEYS, resolveTeams } from "./team-key.ts";

function agent(overrides: Partial<AgentView> & { key: string }): AgentView {
  return {
    sessionId: "s1",
    agentId: null,
    agentType: null,
    folder: "a",
    branch: null,
    status: "working",
    waitingReason: null,
    activity: null,
    bubble: "",
    updatedAt: 0,
    latencyMs: null,
    ...overrides,
  };
}

describe("resolveTeams", () => {
  it("메인(folder a) 혼자 → 팀 a", () => {
    const main = agent({ key: "main", agentId: null, folder: "a" });
    const result = resolveTeams([main], EMPTY_TEAM_KEYS);
    expect(result.teamOf.get("main")).toBe("a");
    expect(result.provisional.has("main")).toBe(false);
  });

  it("메인 a가 있는 세션의 서브(folder web) → 메인 팀 a", () => {
    const main = agent({ key: "main", sessionId: "s1", folder: "a" });
    const sub = agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      agentType: "general-purpose",
      folder: "web",
    });
    const result = resolveTeams([main, sub], EMPTY_TEAM_KEYS);
    expect(result.teamOf.get("sub")).toBe("a");
    expect(result.provisional.has("sub")).toBe(false);
  });

  it("서브만 먼저 보이면(folder web) → 임시 팀 web·provisional", () => {
    const sub = agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      folder: "web",
    });
    const result = resolveTeams([sub], EMPTY_TEAM_KEYS);
    expect(result.teamOf.get("sub")).toBe("web");
    expect(result.provisional.has("sub")).toBe(true);
  });

  it("다음 호출에 메인 a가 보이면 → 서브는 a로 옮기고 provisional이 빠진다", () => {
    const sub = agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      folder: "web",
    });
    const first = resolveTeams([sub], EMPTY_TEAM_KEYS);

    const main = agent({ key: "main", sessionId: "s1", folder: "a" });
    const second = resolveTeams([main, sub], first);

    expect(second.teamOf.get("sub")).toBe("a");
    expect(second.provisional.has("sub")).toBe(false);
    expect(second.teamOf.get("main")).toBe("a");
  });

  it("그 뒤 메인 행 folder가 b로 바뀌어도 둘 다 a로 유지", () => {
    const sub = agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      folder: "web",
    });
    const first = resolveTeams([sub], EMPTY_TEAM_KEYS);
    const main = agent({ key: "main", sessionId: "s1", folder: "a" });
    const second = resolveTeams([main, sub], first);

    const mainChanged = agent({ key: "main", sessionId: "s1", folder: "b" });
    const third = resolveTeams([mainChanged, sub], second);

    expect(third.teamOf.get("main")).toBe("a");
    expect(third.teamOf.get("sub")).toBe("a");
  });

  it("메인이 사라져도 서브는 a에 남는다", () => {
    const sub = agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      folder: "web",
    });
    const first = resolveTeams([sub], EMPTY_TEAM_KEYS);
    const main = agent({ key: "main", sessionId: "s1", folder: "a" });
    const second = resolveTeams([main, sub], first);

    const third = resolveTeams([sub], second);

    expect(third.teamOf.get("sub")).toBe("a");
    expect(third.teamOf.has("main")).toBe(false);
  });

  it("다른 세션의 메인이 같은 folder면 같은 팀이 된다", () => {
    const main1 = agent({ key: "m1", sessionId: "s1", folder: "shared" });
    const main2 = agent({ key: "m2", sessionId: "s2", folder: "shared" });
    const result = resolveTeams([main1, main2], EMPTY_TEAM_KEYS);

    expect(result.teamOf.get("m1")).toBe("shared");
    expect(result.teamOf.get("m2")).toBe("shared");
  });

  it("사라졌다 다시 온 key는 새로 정한다", () => {
    const sub = agent({
      key: "sub",
      sessionId: "s1",
      agentId: "sub-1",
      folder: "web",
    });
    const main = agent({ key: "main", sessionId: "s1", folder: "a" });
    const seated = resolveTeams([main, sub], EMPTY_TEAM_KEYS);
    expect(seated.teamOf.get("sub")).toBe("a");

    const gone = resolveTeams([main], seated);
    expect(gone.teamOf.has("sub")).toBe(false);

    // 메인 없이 같은 key가 돌아오면 다시 provisional부터 시작한다.
    const back = resolveTeams([sub], gone);
    expect(back.teamOf.get("sub")).toBe("web");
    expect(back.provisional.has("sub")).toBe(true);
  });
});
