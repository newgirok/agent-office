/**
 * 데모(`?demo=all`·`?demo=cycle`) 팀 장면 — 설계 §6, 브리프 Task 9.
 * 감독(`createDirector`)에 `demoAll`·`demoCycleAt`을 직접 넣고, 자리를 잡을
 * 때까지 tick해 완료 기준을 순수 함수 수준에서 확인한다. 가짜 `wallClock`을
 * 써서 그리기 시각(`now`)·쉬기 판단(`wallClock`)을 같은 값으로 묶는다
 * (Review Focus 4).
 */

import { describe, expect, it } from "vitest";
import { demoAll } from "../office/demo-all.ts";
import { DEMO_CYCLE_LENGTH, demoCycleAt } from "../office/demo-cycle.ts";
import type { CharacterFrame, Director } from "./director.ts";
import { createDirector } from "./director.ts";
import type { RoleIcon } from "./sprites/character/role-icons.ts";

const T = 1_700_000_000_000;

/** `now`부터 `budgetMs`까지 50ms 간격으로 tick해 자리를 잡는다. */
function settle(
  director: Director,
  now: number,
  budgetMs = 8000,
): readonly CharacterFrame[] {
  let frames: readonly CharacterFrame[] = [];
  for (let at = now + 50; at <= now + budgetMs; at += 50) {
    frames = director.tick(at);
  }
  return frames;
}

/** `?demo=all`은 한 번만 보여 주는 장면이라(주기 없음) 소파까지 걷는
 * 캐릭터가 늦어도 넉넉히 기다린다. */
const ALL_SETTLE_BUDGET_MS = 15_000;

const ALL_ROLE_ICONS: readonly RoleIcon[] = [
  "crown",
  "hammer",
  "glasses",
  "shield",
  "compass",
  "set-square",
  "book",
  "ring",
];

describe("demoAll — ?demo=all 팀 장면(설계 §6)", () => {
  function settledBoard() {
    const director = createDirector({
      now: T,
      reducedMotion: false,
      wallClock: () => T,
    });
    director.setAgents(demoAll(T));
    const frames = settle(director, T, ALL_SETTLE_BUDGET_MS);
    return { board: director.board(), frames };
  }

  it("구역 넷이 모두 차고, 한 구역은 hidden 1, 숨은 팀 2개 중 하나는 기다림", () => {
    const { board } = settledBoard();
    expect(board.zones.filter((z) => z !== null)).toHaveLength(4);
    expect(board.zones.some((z) => z?.hidden === 1)).toBe(true);
    expect(board.hiddenTeams).toBe(2);
    expect(board.hiddenTeamsWaiting).toBe(true);
  });

  it("보이는 프레임의 역할 아이콘이 8종 모두 나온다(모르는 agentType 포함)", () => {
    const { frames } = settledBoard();
    const icons = new Set(
      frames.filter((f) => f.visible).map((f) => f.roleIcon),
    );
    for (const icon of ALL_ROLE_ICONS) expect(icons.has(icon)).toBe(true);
  });

  it("소파에서 쉬는 리드가 하나고, 그 밖의(보이는) 리드는 모두 자기 책상이다", () => {
    const { frames } = settledBoard();
    const resting = frames.filter((f) => f.pose === "sofa-rest");
    expect(resting).toHaveLength(1);

    const otherVisibleLeads = frames.filter(
      (f) => f.visible && f.lead && f.pose !== "sofa-rest",
    );
    expect(otherVisibleLeads.length).toBeGreaterThan(0);
    for (const lead of otherVisibleLeads) expect(lead.deskId).not.toBeNull();
  });

  it("보이는 팀마다 waiting이나 failed 멤버가 있다(바꾸기에 끼어들지 않음)", () => {
    const agents = demoAll(T);
    const { board } = settledBoard();
    for (const zone of board.zones) {
      if (zone === null) continue;
      const members = agents.filter((a) => a.folder === zone.name);
      const urgent = members.some(
        (a) => a.status === "waiting" || a.status === "failed",
      );
      expect(urgent).toBe(true);
    }
  });
});

describe("demoCycleAt — ?demo=cycle 팀 장면(설계 §6)", () => {
  it("DEMO_CYCLE_LENGTH는 14다", () => {
    expect(DEMO_CYCLE_LENGTH).toBe(14);
  });

  it("브리프 대본대로 팀 자리가 바뀐다", () => {
    let wall = T;
    const director = createDirector({
      now: T,
      reducedMotion: false,
      wallClock: () => wall,
    });

    function at(index: number): readonly CharacterFrame[] {
      wall = T + index * 8000;
      director.setAgents(demoCycleAt(index, wall));
      return settle(director, wall);
    }

    let frames: readonly CharacterFrame[] = [];
    for (let i = 0; i <= 4; i += 1) frames = at(i);
    const sub6AfterIndex4 = frames.find((f) => f.key === "team-b-sub-6");
    expect(sub6AfterIndex4?.visible).toBe(true);

    for (let i = 5; i <= 6; i += 1) frames = at(i);
    const teamCAfterIndex6 = frames.find((f) => f.key === "team-c-lead");
    expect(teamCAfterIndex6?.pose).toBe("sofa-rest");

    for (let i = 7; i <= 9; i += 1) frames = at(i);
    const boardAfterIndex9 = director.board();
    expect(boardAfterIndex9.zones.some((z) => z?.name === "team-e")).toBe(true);
    expect(boardAfterIndex9.zones.some((z) => z?.name === "team-c")).toBe(
      false,
    );
    const teamCLeadAfterIndex9 = frames.find((f) => f.key === "team-c-lead");
    expect(teamCLeadAfterIndex9?.visible).toBe(false);

    for (let i = 10; i <= 12; i += 1) frames = at(i);
    const teamDAfterIndex12 = frames.find((f) => f.key === "team-d-lead");
    expect(teamDAfterIndex12?.pose).not.toBe("sofa-rest");
    expect(teamDAfterIndex12?.visible).toBe(true);
    expect(teamDAfterIndex12?.deskId).not.toBeNull();
  });
});
