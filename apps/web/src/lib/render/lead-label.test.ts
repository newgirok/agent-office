import { describe, expect, it } from "vitest";
import type { CharacterFrame } from "./director-frame.ts";
import { branchTail, labelLeads } from "./lead-label.ts";

function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 0,
    y: 0,
    pose: "stand",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: 0,
    monitor: null,
    bubble: "",
    status: "working",
    label: "리드",
    folder: "app",
    visible: true,
    roleIcon: "crown",
    lead: true,
    updatedAt: 0,
    ...over,
  };
}

describe("branchTail", () => {
  it("슬래시 뒤를 줄이지 않고 그대로(칸에 맞추는 일은 오버레이 쪽)", () => {
    expect(branchTail("stage-5/office-3d")).toBe("office-3d");
  });

  it("슬래시 없는 짧은 이름은 그대로", () => {
    expect(branchTail("main")).toBe("main");
  });

  it("끝이 슬래시(꼬리 없음)·빈 글·null은 null", () => {
    expect(branchTail("feature/")).toBeNull();
    expect(branchTail("")).toBeNull();
    expect(branchTail(null)).toBeNull();
  });
});

describe("labelLeads", () => {
  function branchMap(
    entries: Readonly<Record<string, string | null>>,
  ): (key: string) => string | null {
    return (key) => entries[key] ?? null;
  }

  it("같은 구역 리드 둘, 브랜치가 서로 다르면 브랜치 꼬리로", () => {
    const frames = [
      frame({ key: "a", deskId: 0 }),
      frame({ key: "b", deskId: 1 }),
    ];
    const result = labelLeads(
      frames,
      branchMap({ a: "main", b: "stage-5/office-3d" }),
    );
    expect(result.find((f) => f.key === "a")?.label).toBe("main");
    expect(result.find((f) => f.key === "b")?.label).toBe("office-3d");
  });

  it("같은 브랜치면 번호로", () => {
    const frames = [
      frame({ key: "a", deskId: 0 }),
      frame({ key: "b", deskId: 1 }),
    ];
    const result = labelLeads(frames, branchMap({ a: "main", b: "main" }));
    expect(result.find((f) => f.key === "a")?.label).toBe("리드 1");
    expect(result.find((f) => f.key === "b")?.label).toBe("리드 2");
  });

  it("하나라도 브랜치를 모르면(null) 번호로", () => {
    const frames = [
      frame({ key: "a", deskId: 0 }),
      frame({ key: "b", deskId: 1 }),
    ];
    const result = labelLeads(frames, branchMap({ a: "main" }));
    expect(result.find((f) => f.key === "a")?.label).toBe("리드 1");
    expect(result.find((f) => f.key === "b")?.label).toBe("리드 2");
  });

  it("다른 구역 리드 둘은 그대로 — 같은 객체", () => {
    const a = frame({ key: "a", deskId: 0 });
    const b = frame({ key: "b", deskId: 6 });
    const result = labelLeads([a, b], branchMap({ a: "main", b: "dev" }));
    expect(result[0]).toBe(a);
    expect(result[1]).toBe(b);
  });

  it("visible:false 리드는 셈에서 빠진다(나머지 하나는 그대로)", () => {
    const a = frame({ key: "a", deskId: 0 });
    const b = frame({ key: "b", deskId: 1, visible: false });
    const result = labelLeads([a, b], branchMap({ a: "main", b: "dev" }));
    expect(result[0]).toBe(a);
    expect(result[1]).toBe(b);
  });

  it("리드가 아닌 프레임은 같은 객체 그대로", () => {
    const lead = frame({ key: "a", deskId: 0 });
    const sub = frame({ key: "b", deskId: 1, lead: false, label: "구현" });
    const result = labelLeads([lead, sub], branchMap({ a: "main" }));
    expect(result[1]).toBe(sub);
  });
});
