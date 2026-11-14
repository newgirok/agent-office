import { describe, expect, it } from "vitest";
import { BASE_PALETTE } from "./palette.ts";
import { validateSprite } from "./sprite.ts";
import type { MonitorScreen } from "./office-sprites.ts";
import { MONITOR_SCREENS, OFFICE_SPRITES } from "./office-sprites.ts";

const SCREENS: readonly MonitorScreen[] = [
  "off",
  "on",
  "text",
  "progress",
  "check",
  "alert",
  "error",
];

describe("OFFICE_SPRITES", () => {
  it("가구가 20종 이상 있다", () => {
    expect(Object.keys(OFFICE_SPRITES).length).toBeGreaterThanOrEqual(20);
  });

  it("모든 가구 그림이 형식 검사를 통과한다", () => {
    for (const [name, def] of Object.entries(OFFICE_SPRITES)) {
      expect(validateSprite(name, def, BASE_PALETTE)).toEqual([]);
    }
  });

  it("4단계 새 가구 — chair-lead 20×13, zone-sign 64×10, team-overflow 22×12이다", () => {
    const sizes: Readonly<Record<string, readonly [number, number]>> = {
      "chair-lead": [20, 13],
      "zone-sign": [64, 10],
      "team-overflow": [22, 12],
    };
    for (const [name, [width, height]] of Object.entries(sizes)) {
      const sprite = OFFICE_SPRITES[name];
      if (sprite === undefined) throw new Error(`${name} 없음`);
      expect([sprite.width, sprite.height]).toEqual([width, height]);
    }
  });
});

describe("MONITOR_SCREENS", () => {
  it("화면 7종이 모두 있다", () => {
    for (const screen of SCREENS) {
      expect(MONITOR_SCREENS[screen]).toBeDefined();
    }
    expect(Object.keys(MONITOR_SCREENS)).toHaveLength(SCREENS.length);
  });

  it("모든 화면이 형식 검사를 통과하고 크기가 같다", () => {
    const first = MONITOR_SCREENS.off;
    for (const screen of SCREENS) {
      const def = MONITOR_SCREENS[screen];
      expect(validateSprite(`monitor-${screen}`, def, BASE_PALETTE)).toEqual(
        [],
      );
      expect([def.width, def.height]).toEqual([first.width, first.height]);
    }
  });

  it("화면끼리 그림이 서로 다르다", () => {
    const keys = new Set(
      SCREENS.map((screen) => MONITOR_SCREENS[screen].rows.join("\n")),
    );
    expect(keys.size).toBe(SCREENS.length);
  });

  it("기다림 화면은 노랑 바탕에 진갈 느낌표", () => {
    const screen = MONITOR_SCREENS.alert.rows
      .slice(2, 7)
      .map((row) => row.slice(2, 10))
      .join("");
    expect(new Set(screen)).toEqual(new Set(["J", "O"]));
  });
});
