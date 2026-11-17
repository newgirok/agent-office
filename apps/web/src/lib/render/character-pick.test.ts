import { expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { pickCharacter } from "./character-pick.ts";
import { footPoint, headPoint } from "./overlay-points.ts";
import { fitView } from "./view-fit.ts";

const fit = fitView(960, 576);

function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 100,
    y: 90,
    pose: "stand",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: null,
    zone: null,
    monitor: null,
    bubble: "",
    status: "working",
    label: "app",
    folder: "app",
    visible: true,
    roleIcon: "ring",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}

it("머리 점~발 점 세로, 폭 12×logicalScale 상자 안을 누르면 그 key", () => {
  const f = frame();
  const head = headPoint(f, fit);
  const foot = footPoint(f, fit);
  const midY = Math.round((head.y + foot.y) / 2);
  expect(pickCharacter([f], fit, foot.x, midY)).toBe("a");
});

it("상자 가장자리(발 점)도 안으로 친다", () => {
  const f = frame();
  const foot = footPoint(f, fit);
  expect(pickCharacter([f], fit, foot.x, foot.y)).toBe("a");
});

it("빈 바닥을 누르면 null", () => {
  const f = frame();
  const foot = footPoint(f, fit);
  expect(pickCharacter([f], fit, foot.x + 200, foot.y)).toBeNull();
});

it("visible: false인 캐릭터는 판정에서 빠진다", () => {
  const f = frame({ visible: false });
  const foot = footPoint(f, fit);
  expect(pickCharacter([f], fit, foot.x, foot.y)).toBeNull();
});

it("두 캐릭터 상자가 겹친 점을 누르면 발 y가 큰(화면 앞) 쪽", () => {
  // 같은 화면 x(379)에, back은 위(158~192), front는 한 칸 안쪽이라 아래로
  // 밀려(164~198) 겹치는 칸(164~192)이 생긴다 — 그 겹친 점을 누른다.
  const back = frame({ key: "back", x: 100, y: 90 });
  const front = frame({ key: "front", x: 105, y: 95 });
  const backHead = headPoint(back, fit);
  const backFoot = footPoint(back, fit);
  const frontHead = headPoint(front, fit);
  const frontFoot = footPoint(front, fit);
  expect(backHead.x).toBe(frontHead.x);
  expect(frontFoot.y).toBeGreaterThan(backFoot.y);
  expect(frontHead.y).toBeLessThan(backFoot.y);

  const overlapY = Math.round((frontHead.y + backFoot.y) / 2);
  expect(pickCharacter([back, front], fit, backFoot.x, overlapY)).toBe("front");
  // 순서를 바꿔도(배열 순서와 상관없이) 같은 결과.
  expect(pickCharacter([front, back], fit, backFoot.x, overlapY)).toBe("front");
});
