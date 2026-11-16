import { describe, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import { deskScreens } from "./desk-screens.ts";
import type { CharacterFrame } from "./director.ts";
import { DESKS } from "./office-layout.ts";
import type { MonitorScreen } from "./sprites/office-sprites.ts";

function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 100,
    y: 90,
    pose: "stand",
    frame: 0,
    icon: null,
    iconLift: 0,
    look: lookFor("a"),
    deskId: null,
    monitor: null,
    bubble: "",
    status: "working",
    label: "",
    visible: true,
    roleIcon: "compass",
    lead: false,
    updatedAt: 0,
    ...over,
  };
}

function offExcept(changes: Readonly<Record<number, MonitorScreen>>) {
  return DESKS.map((desk) => changes[desk.id] ?? "off");
}

describe("deskScreens", () => {
  it("빈 프레임 → 24개 모두 off", () => {
    const screens = deskScreens([]);
    expect(screens).toHaveLength(DESKS.length);
    expect(screens).toEqual(offExcept({}));
  });

  it("deskId 3·monitor alert → 3번만 alert", () => {
    expect(deskScreens([frame({ deskId: 3, monitor: "alert" })])).toEqual(
      offExcept({ 3: "alert" }),
    );
  });

  it("monitor null → off, 같은 책상의 다음 프레임 화면을 쓴다", () => {
    expect(deskScreens([frame({ deskId: 5, monitor: null })])).toEqual(
      offExcept({}),
    );
    expect(
      deskScreens([
        frame({ key: "a", deskId: 5, monitor: null }),
        frame({ key: "b", deskId: 5, monitor: "text" }),
        frame({ key: "c", deskId: 5, monitor: "error" }),
      ]),
    ).toEqual(offExcept({ 5: "text" }));
  });

  it("없는 책상(deskId 99)은 무시", () => {
    expect(deskScreens([frame({ deskId: 99, monitor: "check" })])).toEqual(
      offExcept({}),
    );
  });

  it("모르는 화면 값 → off", () => {
    const unknown = "rainbow" as unknown as MonitorScreen;
    expect(deskScreens([frame({ deskId: 2, monitor: unknown })])).toEqual(
      offExcept({}),
    );
  });
});
