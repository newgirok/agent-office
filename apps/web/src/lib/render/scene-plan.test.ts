import { describe, expect, it } from "vitest";
import { lookFor } from "./character-look.ts";
import type { CharacterFrame } from "./director.ts";
import { DESKS } from "./office-layout.ts";
import type { SceneItem } from "./scene-plan.ts";
import { characterOrigin, iconOrigin, planScene } from "./scene-plan.ts";
import { HEAD_OFFSETS, ICON_SPRITES } from "./sprites/character-sprites.ts";

function frame(
  key: string,
  overrides: Partial<CharacterFrame> = {},
): CharacterFrame {
  return {
    key,
    x: 30,
    y: 66,
    pose: "stand",
    frame: 0,
    icon: null,
    iconLift: 0,
    look: lookFor(key),
    deskId: null,
    monitor: null,
    bubble: "",
    status: "working",
    label: key,
    visible: true,
    roleIcon: "ring",
    lead: false,
    updatedAt: 0,
    ...overrides,
  };
}

function seated(
  key: string,
  deskId: number,
  more: Partial<CharacterFrame> = {},
) {
  const seat = DESKS[deskId]?.seat ?? { x: 0, y: 0 };
  return frame(key, {
    ...seat,
    pose: "sit-type",
    deskId,
    monitor: "text",
    ...more,
  });
}

function names(items: readonly SceneItem[]): string[] {
  return items.map((item) =>
    item.kind === "monitor"
      ? `monitor-${item.deskId}:${item.screen}`
      : item.frame.key,
  );
}

// 책상이 24개로 늘면서 여러 구역이 같은 y(책상 줄)를 나눠 쓴다 — planScene은
// y로만 묶음을 줄 세우므로(같은 y면 책상 묶음이 먼저), 그 순서는 id 순서가
// 아니라 "y로 안정 정렬한 DESKS" 순서다.
const BY_ROW_Y = [...DESKS].sort((a, b) => a.seat.y - b.seat.y);

describe("planScene", () => {
  it("빈 입력이면 책상 24개 모니터만 모두 off(y로 묶은 순서)", () => {
    expect(names(planScene([]).items)).toEqual(
      BY_ROW_Y.map((desk) => `monitor-${desk.id}:off`),
    );
  });

  it("책상의 모니터는 그 책상을 deskId로 가진 프레임의 monitor — 앉아 있지 않아도", () => {
    const away = frame("away", { deskId: 4, monitor: "on", y: 66 });
    const plan = planScene([seated("a", 1, { monitor: "alert" }), away]);
    const screens = plan.items.flatMap((item) =>
      item.kind === "monitor" ? [item.screen] : [],
    );
    expect(screens).toEqual(
      BY_ROW_Y.map((desk) =>
        desk.id === 1 ? "alert" : desk.id === 4 ? "on" : "off",
      ),
    );
  });

  it("앉은 캐릭터 바로 뒤에 그 책상 모니터, 선 캐릭터는 발 y 순서로 책상 사이에 끼운다", () => {
    const plan = planScene([
      frame("walker", { y: 122, pose: "walk-left" }),
      seated("back", 4),
      frame("window", { y: 46, pose: "stand-window" }),
      seated("front", 0),
    ]);
    expect(names(plan.items)).toEqual([
      "window",
      "front",
      "monitor-0:text",
      "monitor-1:off",
      "monitor-2:off",
      "monitor-6:off",
      "monitor-7:off",
      "monitor-8:off",
      "walker",
      "monitor-3:off",
      "back",
      "monitor-4:text",
      "monitor-5:off",
      "monitor-9:off",
      "monitor-10:off",
      "monitor-11:off",
      "monitor-12:off",
      "monitor-13:off",
      "monitor-14:off",
      "monitor-18:off",
      "monitor-19:off",
      "monitor-20:off",
      "monitor-15:off",
      "monitor-16:off",
      "monitor-17:off",
      "monitor-21:off",
      "monitor-22:off",
      "monitor-23:off",
    ]);
  });

  it("자기 좌석에 막 도착해 아직 걷는 자세면 앉은 캐릭터가 아니라 모니터 앞에 그린다", () => {
    const arriving = seated("arriving", 2, { pose: "walk-down" });
    const order = names(planScene([arriving]).items);
    // 같은 줄(y)의 책상 묶음은 모두 선 캐릭터 묶음보다 먼저 온다(같은 y면
    // 책상 묶음이 먼저) — 책상이 24개로 늘어 "바로 뒤"가 아니라 그 줄 전체 뒤다.
    const sameRowCount = DESKS.filter(
      (desk) => desk.seat.y === DESKS[2]?.seat.y,
    ).length;
    expect(order.indexOf("arriving")).toBe(sameRowCount);
    expect(order.indexOf("monitor-2:text")).toBeLessThan(
      order.indexOf("arriving"),
    );
  });

  it("visible false·모르는 자세·프레임·아이콘·잘못된 좌표는 그 캐릭터만 건너뛴다", () => {
    const bad = [
      frame("hidden", { visible: false }),
      frame("pose", { pose: "dance" as CharacterFrame["pose"] }),
      frame("frame", { frame: 7 }),
      frame("icon", { icon: "bomb" as CharacterFrame["icon"] }),
      frame("nan", { x: Number.NaN }),
      frame("ok", { icon: "magnifier" }),
    ];
    const plan = planScene(bad);
    const keys = plan.items.flatMap((item) =>
      item.kind === "character" ? [item.frame.key] : [],
    );
    expect(keys).toEqual(["ok"]);
    expect(plan.marks.map((m) => m.frame.key)).toEqual(["ok", "ok"]);
  });

  it("역할 표시는 items의 캐릭터 순서로 먼저, 그 뒤 머리 위 아이콘(아래가 뒤)", () => {
    const plan = planScene([
      seated("low", 3, { icon: "alert", pose: "sit-raise-hand" }),
      frame("high", { y: 46, icon: "check" }),
    ]);
    expect(plan.marks.map((m) => `${m.frame.key}:${m.sprite}`)).toEqual([
      "high:role-ring",
      "low:role-ring",
      "high:check",
      "low:alert",
    ]);
  });

  it("앉은 캐릭터의 역할 표시 at = (좌석 x − 10, 좌석 y + 2) = (94, 93), sprite는 role-<아이콘>", () => {
    const plan = planScene([
      seated("lead", 0, { roleIcon: "crown", lead: true }),
    ]);
    const mark = plan.marks.find((m) => m.frame.key === "lead");
    expect(mark?.sprite).toBe("role-crown");
    expect(mark?.at).toEqual({ x: 94, y: 93 });
  });

  it("visible: false 프레임은 역할 표시도 없다", () => {
    const plan = planScene([frame("hidden", { visible: false })]);
    expect(plan.marks).toEqual([]);
  });
});

describe("좌표", () => {
  it("캐릭터 틀 왼쪽 위 = 발 위치 − 발 기준점", () => {
    expect(characterOrigin(frame("a", { x: 100, y: 91 }))).toEqual({
      x: 90,
      y: 66,
    });
  });

  it("아이콘은 머리 위 가운데, iconLift만큼 위로 뜨고 프레임 번호로는 튀지 않는다", () => {
    const icon = ICON_SPRITES.alert;
    const head = HEAD_OFFSETS["sit-raise-hand"][0] ?? { x: 0, y: 0 };
    const base = seated("a", 0, { pose: "sit-raise-hand", icon: "alert" });
    const still = iconOrigin(base, icon);
    const origin = characterOrigin(base);
    const offCenter = still.x + icon.width / 2 - (origin.x + head.x + 7);
    expect(Math.abs(offCenter)).toBeLessThanOrEqual(0.5);
    expect(still.y + icon.height).toBeLessThanOrEqual(origin.y + head.y);
    expect(iconOrigin({ ...base, frame: 1 }, icon)).toEqual(still);
    expect(iconOrigin({ ...base, iconLift: 2 }, icon)).toEqual({
      x: still.x,
      y: still.y - 2,
    });
  });
});
