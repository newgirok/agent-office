// @vitest-environment jsdom
// 팀 팻말·+N·+N팀 DOM — 4단계 task-6-brief.md Step 1, 기준점은 3D 투영(5단계 Task 7).
import { afterEach, beforeEach, expect, it } from "vitest";
import type { OfficeBoard } from "./team-seating.ts";
import { createSignOverlay, type SignOverlay } from "./overlay-signs.ts";
import { WAITING_Z } from "./overlay-bubble.ts";
import {
  SIGN_TEXT_WIDTH,
  signPoint,
  teamOverflowPoint,
} from "./overlay-points.ts";
import { fitView } from "./view-fit.ts";

const big = fitView(960, 576);
const small = fitView(480, 288);

let container: HTMLDivElement;
let overlay: SignOverlay;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  overlay = createSignOverlay(container);
});

afterEach(() => {
  overlay.destroy();
  container.remove();
});

function board(over: Partial<OfficeBoard> = {}): OfficeBoard {
  return {
    zones: [null, null, null, null],
    hiddenTeams: 0,
    hiddenTeamsWaiting: false,
    ...over,
  };
}

function signOf(zone = 0): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-zone="${zone}"][data-part="sign"]`,
  );
  if (el === null) throw new Error(`구역 ${zone} 팻말이 없다`);
  return el;
}

function zoneOverflowOf(zone = 0): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-zone="${zone}"][data-part="zone-overflow"]`,
  );
  if (el === null) throw new Error(`구역 ${zone} 넘침이 없다`);
  return el;
}

function teamOverflowOf(): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    '[data-part="team-overflow"]',
  );
  if (el === null) throw new Error("팀 넘침이 없다");
  return el;
}

it("팻말은 textContent만 적고 자식이 생기지 않는다(S5) — +N은 숨은 기다림이면 !와 waiting", () => {
  overlay.update(
    board({
      zones: [
        { name: "<b>x</b>", hidden: 2, hiddenWaiting: true },
        null,
        null,
        null,
      ],
    }),
    small,
  );

  const sign = signOf(0);
  expect(sign.textContent).toBe("<b>x</b>");
  expect(sign.children).toHaveLength(0);
  expect(sign.hidden).toBe(false);

  const overflow = zoneOverflowOf(0);
  expect(overflow.textContent).toBe("!+2");
  expect(overflow.className).toContain("waiting");
  expect(overflow.hidden).toBe(false);

  expect(signOf(1).hidden).toBe(true);
});

it("+N은 hidden이 0이면 숨는다", () => {
  overlay.update(
    board({ zones: [{ name: "app", hidden: 0, hiddenWaiting: false }] }),
    small,
  );

  expect(zoneOverflowOf(0).hidden).toBe(true);
});

it("+N팀은 숨은 기다림이 있으면 !+N팀과 waiting, 없으면 +N팀만", () => {
  overlay.update(board({ hiddenTeams: 3, hiddenTeamsWaiting: false }), small);
  const teamOverflow = teamOverflowOf();
  expect(teamOverflow.textContent).toBe("+3팀");
  expect(teamOverflow.className).not.toContain("waiting");
  expect(teamOverflow.hidden).toBe(false);

  overlay.update(board({ hiddenTeams: 3, hiddenTeamsWaiting: true }), small);
  expect(teamOverflowOf().textContent).toBe("!+3팀");
  expect(teamOverflowOf().className).toContain("waiting");
});

it("+N팀이 0이면 숨는다", () => {
  overlay.update(board({ hiddenTeams: 0 }), small);
  expect(teamOverflowOf().hidden).toBe(true);
});

it("팻말 글은 3D 판 글 시작점(signPoint)에 세로 가운데로, 폭은 판 글 칸", () => {
  const withZone0 = board({
    zones: [{ name: "app", hidden: 0, hiddenWaiting: false }],
  });

  overlay.update(withZone0, big);
  const at = signPoint(0, big);
  expect(signOf(0).style.transform).toContain(
    `translate(${at?.x}px, ${at?.y}px)`,
  );
  expect(signOf(0).style.transform).toContain("-50%");
  expect(signOf(0).style.maxWidth).toBe(
    `${Math.round(SIGN_TEXT_WIDTH * big.logicalScale)}px`,
  );
});

it("+N팀은 벽 판 가운데(teamOverflowPoint)", () => {
  overlay.update(board({ hiddenTeams: 2 }), big);
  const at = teamOverflowPoint(big);
  expect(teamOverflowOf().style.transform).toContain(
    `translate(${at.x}px, ${at.y}px)`,
  );
});

it("작은 창에서도 팻말·+N·+N팀은 보인다(글자만 작은 클래스) — 큰 창은 signLarge", () => {
  const b = board({
    zones: [{ name: "app", hidden: 1, hiddenWaiting: false }],
    hiddenTeams: 1,
  });

  overlay.update(b, small);
  expect(signOf(0).hidden).toBe(false);
  expect(zoneOverflowOf(0).hidden).toBe(false);
  expect(teamOverflowOf().hidden).toBe(false);
  expect(signOf(0).className).not.toContain("signLarge");

  overlay.update(b, big);
  expect(signOf(0).className).toContain("signLarge");
});

it("팻말 글자 z-index는 기다림 말풍선 최대값(WAITING_Z)보다 크다", () => {
  const withZone0 = board({
    zones: [{ name: "app", hidden: 0, hiddenWaiting: false }],
  });

  overlay.update(withZone0, big);

  expect(Number(signOf(0).style.zIndex)).toBeGreaterThan(WAITING_Z);
});

it("같은 board로 두 번 update하면 DOM에 다시 쓰지 않는다", () => {
  const b = board({
    zones: [{ name: "app", hidden: 2, hiddenWaiting: true }],
    hiddenTeams: 1,
    hiddenTeamsWaiting: true,
  });
  overlay.update(b, big);

  const observer = new MutationObserver(() => {});
  observer.observe(container, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });

  overlay.update(b, big);

  expect(observer.takeRecords()).toHaveLength(0);
  observer.disconnect();
});
