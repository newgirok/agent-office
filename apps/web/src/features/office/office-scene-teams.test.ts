// @vitest-environment jsdom
// office-scene이 director.board()를 읽어 팀 팻말·+N·+N팀 DOM(overlay-signs.ts)을
// 매 tick 갱신하는지 — 수치는 overlay-signs.test.ts에서 이미 검사하므로, 여기서는
// 장면에 실제로 붙는지만 본다. office-scene.test.ts가 이미 250줄이라 나눈다.
import { afterEach, beforeEach, expect, it } from "vitest";
import { startOfficeScene } from "./office-scene.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

let viewport: HTMLDivElement;
let host: HTMLDivElement;
let overlayHost: HTMLDivElement;

beforeEach(() => {
  viewport = document.createElement("div");
  host = document.createElement("div");
  overlayHost = document.createElement("div");
  host.appendChild(overlayHost);
  viewport.appendChild(host);
  document.body.appendChild(viewport);
});

afterEach(() => {
  viewport.remove();
});

it("폴더 5개(팀 5개)면 구역 4개를 넘겨 team-overflow가 보이고 글 +1팀", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [
      agent("a", { folder: "p0" }),
      agent("b", { folder: "p1" }),
      agent("c", { folder: "p2" }),
      agent("d", { folder: "p3" }),
      agent("e", { folder: "p4" }),
    ],
  });
  await startOfficeScene({
    host,
    overlayHost,
    store,
    mountRenderer: () => Promise.resolve(fake.renderer),
    reducedMotion: true,
    now: () => 0,
    document,
  });
  fake.fire();

  const teamOverflow = overlayHost.querySelector<HTMLElement>(
    '[data-part="team-overflow"]',
  );
  expect(teamOverflow?.hidden).toBe(false);
  expect(teamOverflow?.textContent).toBe("+1팀");
});
