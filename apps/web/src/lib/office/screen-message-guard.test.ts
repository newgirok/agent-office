import { describe, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { toScreenMessage } from "./screen-message-guard.ts";

function agent(overrides: Partial<AgentView> = {}): AgentView {
  return {
    key: "k",
    sessionId: "s",
    agentId: null,
    agentType: null,
    folder: "folder",
    branch: "main",
    status: "idle",
    waitingReason: null,
    activity: null,
    bubble: "쉬는 중",
    updatedAt: 0,
    latencyMs: null,
    ...overrides,
  };
}

describe("toScreenMessage", () => {
  it("유효한 upsert는 그대로 돌려준다", () => {
    const msg = { type: "upsert", agent: agent() };
    expect(toScreenMessage(msg)).toEqual(msg);
  });

  it("bubble이 객체면 null", () => {
    const msg = { type: "upsert", agent: agent({ bubble: {} as never }) };
    expect(toScreenMessage(msg)).toBeNull();
  });

  it("status가 허용되지 않은 값이면 null", () => {
    const msg = {
      type: "upsert",
      agent: agent({ status: "sleeping" as never }),
    };
    expect(toScreenMessage(msg)).toBeNull();
  });

  it("updatedAt이 NaN이면 null", () => {
    const msg = { type: "upsert", agent: agent({ updatedAt: NaN }) };
    expect(toScreenMessage(msg)).toBeNull();
  });

  it("latencyMs가 Infinity면 null", () => {
    const msg = { type: "upsert", agent: agent({ latencyMs: Infinity }) };
    expect(toScreenMessage(msg)).toBeNull();
  });

  it("remove에 key가 없으면 null", () => {
    expect(toScreenMessage({ type: "remove" })).toBeNull();
  });

  it("snapshot에 틀린 원소가 섞이면 맞는 원소만 남긴다", () => {
    const good = agent({ key: "good" });
    const bad = { ...agent({ key: "bad" }), status: "sleeping" };
    const msg = { type: "snapshot", agents: [bad, good] };
    expect(toScreenMessage(msg)).toEqual({ type: "snapshot", agents: [good] });
  });
});
