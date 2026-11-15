// @vitest-environment jsdom
// 팀 팻말·+N·+N팀 DOM — task-6-brief.md Step 1.
import { afterEach, beforeEach, expect, it } from "vitest";
import type { OfficeBoard } from "./team-seating.ts";
import { createSignOverlay, type SignOverlay } from "./overlay-signs.ts";
import { TITLEBAR_AVOID_MARGIN, type Rect } from "./overlay-titlebar.ts";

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
    1,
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
    1,
  );

  expect(zoneOverflowOf(0).hidden).toBe(true);
});

it("+N팀은 숨은 기다림이 있으면 !+N팀과 waiting, 없으면 +N팀만", () => {
  overlay.update(board({ hiddenTeams: 3, hiddenTeamsWaiting: false }), 1);
  const teamOverflow = teamOverflowOf();
  expect(teamOverflow.textContent).toBe("+3팀");
  expect(teamOverflow.className).not.toContain("waiting");
  expect(teamOverflow.hidden).toBe(false);

  overlay.update(board({ hiddenTeams: 3, hiddenTeamsWaiting: true }), 1);
  expect(teamOverflowOf().textContent).toBe("!+3팀");
  expect(teamOverflowOf().className).toContain("waiting");
});

it("+N팀이 0이면 숨는다", () => {
  overlay.update(board({ hiddenTeams: 0 }), 1);
  expect(teamOverflowOf().hidden).toBe(true);
});

it("배율 1에서 팻말 maxWidth 60px, 배율 2에서 120px·transform에 188px", () => {
  const withZone0 = board({
    zones: [{ name: "app", hidden: 0, hiddenWaiting: false }],
  });

  overlay.update(withZone0, 1);
  expect(signOf(0).style.maxWidth).toBe("60px");

  overlay.update(withZone0, 2);
  expect(signOf(0).style.maxWidth).toBe("120px");
  expect(signOf(0).style.transform).toContain("188px");
});

it("setForbidden이 +N팀 상자를 덮으면 그 아래로 내려간다", () => {
  overlay.update(board({ hiddenTeams: 1 }), 2);
  const before = teamOverflowOf().style.transform;

  const forbidden: Rect = { x: 0, y: 0, width: 2000, height: 100 };
  overlay.setForbidden(forbidden);
  overlay.update(board({ hiddenTeams: 1 }), 2);

  expect(teamOverflowOf().style.transform).not.toBe(before);
  const match = /, (-?[\d.]+)px\)/.exec(teamOverflowOf().style.transform);
  const y = match?.[1] === undefined ? Number.NaN : Number(match[1]);
  expect(y).toBeGreaterThanOrEqual(forbidden.height + TITLEBAR_AVOID_MARGIN);
});

it("같은 board로 두 번 update하면 DOM에 다시 쓰지 않는다", () => {
  const b = board({
    zones: [{ name: "app", hidden: 2, hiddenWaiting: true }],
    hiddenTeams: 1,
    hiddenTeamsWaiting: true,
  });
  overlay.update(b, 2);

  const observer = new MutationObserver(() => {});
  observer.observe(container, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });

  overlay.update(b, 2);

  expect(observer.takeRecords()).toHaveLength(0);
  observer.disconnect();
});
