/**
 * 90년대 책상 도형(`retro-desks.ts`) — three 없이 조각 목록만 본다(8단계 설계 §3).
 * 문짝 책상은 960에서 "문"으로 읽혀야 하므로 상판 위로 패널 두 칸이 돌출한다.
 */

import { describe, expect, it } from "vitest";
import {
  DESK_SEAT_HEIGHT,
  DESK_TOP_HEIGHT,
  FURNITURE_SCALE,
  HEAD_HEIGHT_SEATED,
} from "../render/world-heights.ts";
import {
  type BoxPart,
  COMPUTER,
  DOOR_DESK,
  STATUS_LIGHT,
  type Template,
} from "./retro-desks.ts";
import { RETRO_TEMPLATES } from "./prop-place.ts";
import { LEAD_CHAIR } from "./retro-chair.ts";

function named(template: Template, name: string): BoxPart[] {
  return template.parts.filter((part) => part.name === name);
}

function top(part: BoxPart): number {
  return part.at[1] + part.size[1] / 2;
}

function bottom(part: BoxPart): number {
  return part.at[1] - part.size[1] / 2;
}

/** 조각이 모두 발자국(x·z, 가운데 기준) 안 — 반올림 여유 1e-6. */
function insideFootprint(template: Template): void {
  const [fx, fz] = template.footprint;
  for (const part of template.parts) {
    const label = `${template.name}/${part.name}`;
    expect(Math.abs(part.at[0]) + part.size[0] / 2, label).toBeLessThanOrEqual(
      fx / 2 + 1e-6,
    );
    expect(Math.abs(part.at[2]) + part.size[2] / 2, label).toBeLessThanOrEqual(
      fz / 2 + 1e-6,
    );
    expect(bottom(part), label).toBeGreaterThanOrEqual(-1e-6);
  }
}

describe("DOOR_DESK — 문짝 책상", () => {
  it("발자국은 Kenney 책상과 같다(자리·길 검사 그대로)", () => {
    expect(DOOR_DESK.footprint[0]).toBeCloseTo(0.734 * FURNITURE_SCALE);
    expect(DOOR_DESK.footprint[1]).toBeCloseTo(0.392 * FURNITURE_SCALE);
    insideFootprint(DOOR_DESK);
  });

  it("문짝 상판 1 + 각목 다리 4 — 다리는 바닥에서 상판 밑까지", () => {
    const [slab] = named(DOOR_DESK, "top");
    expect(named(DOOR_DESK, "top")).toHaveLength(1);
    const legs = named(DOOR_DESK, "leg");
    expect(legs).toHaveLength(4);
    if (slab === undefined) return;
    for (const leg of legs) {
      expect(bottom(leg)).toBeCloseTo(0);
      expect(top(leg)).toBeCloseTo(bottom(slab));
      expect(leg.size[0]).toBe(leg.size[2]); // 4×4 각목
    }
  });

  it("상판 위로 패널 두 칸이 돌출 — 윗면이 책상 높이, 사이에 가운데 띠", () => {
    const [slab] = named(DOOR_DESK, "top");
    const panels = named(DOOR_DESK, "panel");
    expect(panels).toHaveLength(2);
    if (slab === undefined) return;
    for (const panel of panels) {
      expect(bottom(panel)).toBeCloseTo(top(slab));
      expect(top(panel)).toBeCloseTo(DESK_TOP_HEIGHT);
      // 960에서 보이게 과장 — 돌출 0.04 이상, 패널 색이 상판(틀) 색과 다르다.
      expect(panel.size[1]).toBeGreaterThanOrEqual(0.04);
      expect(panel.color).not.toBe(slab.color);
    }
    const [a, b] = panels;
    if (a === undefined || b === undefined) return;
    // 긴 쪽(x)으로 나란히, 사이에 가운데 띠(0.1 이상).
    const [north, south] = a.at[0] < b.at[0] ? [a, b] : [b, a];
    const between =
      south.at[0] - south.size[0] / 2 - (north.at[0] + north.size[0] / 2);
    expect(between).toBeGreaterThan(0.1);
    // 패널마다 가운데 밝은 판이 패널 위에 얹힌다(테가 진하고 판이 밝다).
    const fields = named(DOOR_DESK, "panel-field");
    expect(fields).toHaveLength(2);
    for (const field of fields) {
      expect(bottom(field)).toBeCloseTo(DESK_TOP_HEIGHT);
      expect(field.color).not.toBe(a.color);
    }
  });

  it("패널마다 어두운 홈 테, 경첩 3개(경첩 쪽 띠), 손잡이 구멍 1개", () => {
    expect(named(DOOR_DESK, "groove")).toHaveLength(2);
    expect(named(DOOR_DESK, "hinge")).toHaveLength(3);
    expect(named(DOOR_DESK, "hinge-band")).toHaveLength(1);
    const holes = named(DOOR_DESK, "knob-hole");
    expect(holes).toHaveLength(1);
    expect(holes[0]?.shape).toBe("cylinder");
    // 경첩은 뒤(−z — 앉은 사람 반대쪽, 카메라 쪽) 모서리, 손잡이 구멍은 앞쪽.
    for (const hinge of named(DOOR_DESK, "hinge")) {
      expect(hinge.at[2]).toBeLessThan(-DOOR_DESK.footprint[1] / 2 + 0.05);
    }
    expect(holes[0]?.at[2]).toBeGreaterThan(0);
  });
});

describe("COMPUTER — 베이지 CRT·본체·키보드", () => {
  it("CRT(앞 베젤·유리·몸통·뒤 몸통)·키보드·본체가 있다", () => {
    for (const name of [
      "crt-foot",
      "crt-bezel",
      "crt-glass",
      "crt-body",
      "crt-back",
      "keyboard",
      "tower",
    ]) {
      expect(named(COMPUTER, name), name).toHaveLength(1);
    }
    insideFootprint(COMPUTER);
    // CRT는 문짝 아래 틀(북쪽 끝, −x) 쪽 — 가운데 두면 북쪽 패널을 덮는다.
    expect(named(COMPUTER, "crt-bezel")[0]?.at[0]).toBeLessThan(-0.4);
    // 책상 발자국 안 — 같은 자리(책상 가운데)에 같은 방향으로 놓는다.
    expect(COMPUTER.footprint[0]).toBeLessThanOrEqual(DOOR_DESK.footprint[0]);
    expect(COMPUTER.footprint[1]).toBeLessThanOrEqual(DOOR_DESK.footprint[1]);
  });

  it("CRT·키보드는 책상 위, 본체는 책상 밑 바닥", () => {
    for (const name of ["crt-foot", "keyboard"]) {
      const [part] = named(COMPUTER, name);
      expect(part && bottom(part), name).toBeCloseTo(DESK_TOP_HEIGHT);
    }
    const [tower] = named(COMPUTER, "tower");
    expect(tower && bottom(tower)).toBeCloseTo(0);
    expect(tower && top(tower)).toBeLessThan(DESK_TOP_HEIGHT - 0.1);
    // 화면은 앞(+z — 사람 쪽), 키보드는 화면 앞.
    const [glass] = named(COMPUTER, "crt-glass");
    const [keyboard] = named(COMPUTER, "keyboard");
    expect(glass?.at[2]).toBeGreaterThan(0);
    expect(keyboard?.at[2] ?? 0).toBeGreaterThan(glass?.at[2] ?? 0);
  });

  it("상태 불빛은 뒤 몸통 뒷면(−z, 카메라 쪽) 바로 뒤, 뒷면 대부분을 덮는다", () => {
    const [back] = named(COMPUTER, "crt-back");
    if (back === undefined) throw new Error("crt-back 없음");
    const backFace = back.at[2] - back.size[2] / 2;
    expect(STATUS_LIGHT.at[2]).toBeLessThan(backFace);
    expect(backFace - STATUS_LIGHT.at[2]).toBeLessThan(0.01);
    expect(STATUS_LIGHT.at[1]).toBeCloseTo(back.at[1]);
    expect(STATUS_LIGHT.size[0]).toBeLessThanOrEqual(back.size[0]);
    expect(STATUS_LIGHT.size[1]).toBeLessThanOrEqual(back.size[1]);
    expect(STATUS_LIGHT.size[0] * STATUS_LIGHT.size[1]).toBeGreaterThan(0.12);
    // 책상 뒤 끝을 넘지 않는다.
    expect(-STATUS_LIGHT.at[2]).toBeLessThan(COMPUTER.footprint[1] / 2 + 0.01);
  });
});

describe("RETRO_TEMPLATES", () => {
  it("모든 코드 도형의 조각이 발자국 안·바닥 위", () => {
    for (const template of Object.values(RETRO_TEMPLATES)) {
      insideFootprint(template);
    }
  });
});

describe("LEAD_CHAIR — 팀장 의자", () => {
  it("좌판 윗면 = 앉는 높이, 팔걸이 2, 높은 등받이 + 머리 받침", () => {
    const seats = named(LEAD_CHAIR, "seat");
    expect(seats).toHaveLength(1);
    expect(seats[0] && top(seats[0])).toBeCloseTo(DESK_SEAT_HEIGHT);
    expect(named(LEAD_CHAIR, "arm-pad")).toHaveLength(2);
    const [back] = named(LEAD_CHAIR, "back");
    const [head] = named(LEAD_CHAIR, "headrest");
    if (back === undefined || head === undefined)
      throw new Error("등받이 없음");
    // 등받이는 좌판 뒤(−z)에서 앉은 머리 가까이까지 — 빈 의자도 의자 모양.
    expect(back.at[2]).toBeLessThan(0);
    expect(top(head)).toBeGreaterThan(HEAD_HEIGHT_SEATED - 0.2);
    expect(top(head)).toBeLessThan(HEAD_HEIGHT_SEATED);
    expect(named(LEAD_CHAIR, "column")[0]?.shape).toBe("cylinder");
    insideFootprint(LEAD_CHAIR);
  });
});
