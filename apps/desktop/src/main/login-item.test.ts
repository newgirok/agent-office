import { describe, expect, it } from "vitest";
import { planLoginItemAtStart } from "./login-item.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";

const OFF = { ...DEFAULT_SETTINGS, openAtLogin: false };
const ON = { ...DEFAULT_SETTINGS, openAtLogin: true };

describe("planLoginItemAtStart", () => {
  it("둘 다 꺼짐 — 그대로, 저장·등록 없음", () => {
    expect(
      planLoginItemAtStart(OFF, { openAtLogin: false, enabled: true }),
    ).toEqual({ settings: OFF, save: false, reRegister: null });
  });

  it("설정은 켜짐인데 OS는 꺼짐 — OS 값을 따르고 설정을 고쳐 저장, 등록하지 않음", () => {
    expect(
      planLoginItemAtStart(ON, { openAtLogin: false, enabled: true }),
    ).toEqual({ settings: OFF, save: true, reRegister: null });
  });

  it("설정은 꺼짐인데 OS는 켜짐 — OS 값을 따르고 저장, 다시 등록", () => {
    expect(
      planLoginItemAtStart(OFF, { openAtLogin: true, enabled: true }),
    ).toEqual({ settings: ON, save: true, reRegister: { enabled: true } });
  });

  it("둘 다 켜짐 — 저장 없이 다시 등록", () => {
    expect(
      planLoginItemAtStart(ON, { openAtLogin: true, enabled: true }),
    ).toEqual({ settings: ON, save: false, reRegister: { enabled: true } });
  });

  it("작업 관리자에서 꺼 둔 항목은 다시 등록해도 꺼 둔 채로", () => {
    expect(
      planLoginItemAtStart(ON, { openAtLogin: true, enabled: false }),
    ).toEqual({ settings: ON, save: false, reRegister: { enabled: false } });
  });

  it("다른 설정 값은 건드리지 않는다", () => {
    const saved = { notifyWaiting: false, notifyDone: true, openAtLogin: true };
    expect(
      planLoginItemAtStart(saved, { openAtLogin: false, enabled: true })
        .settings,
    ).toEqual({ notifyWaiting: false, notifyDone: true, openAtLogin: false });
  });
});
