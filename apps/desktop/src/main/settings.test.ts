import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "./settings.ts";

describe("parseSettings", () => {
  it("기본값은 기다림 알림 켬·끝남 알림 끔·로그인 시 시작 끔", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      notifyWaiting: true,
      notifyDone: false,
      openAtLogin: false,
    });
  });

  it("모양이 맞으면 그대로", () => {
    expect(
      parseSettings({
        notifyWaiting: false,
        notifyDone: true,
        openAtLogin: true,
      }),
    ).toEqual({ notifyWaiting: false, notifyDone: true, openAtLogin: true });
  });

  it("객체가 아니면 기본값", () => {
    for (const raw of [null, undefined, 1, "x", [], true]) {
      expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it("틀린 필드만 기본값으로, 맞는 필드는 살린다", () => {
    expect(
      parseSettings({ notifyWaiting: "no", notifyDone: true, openAtLogin: 1 }),
    ).toEqual({ notifyWaiting: true, notifyDone: true, openAtLogin: false });
  });

  it("모르는 필드는 버린다", () => {
    expect(parseSettings({ notifyDone: true, extra: "x" })).toEqual({
      notifyWaiting: true,
      notifyDone: true,
      openAtLogin: false,
    });
  });
});
