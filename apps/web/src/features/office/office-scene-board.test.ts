// @vitest-environment jsdom
// office-scene이 매 tick director.board()를 렌더러 setBoard로 넘기는지(팻말 글은 3D 판
// 텍스처 — render3d/sign-boards.ts), 그리고 팻말·넘침 DOM이 오버레이에 없는지(Review
// Focus 1). office-scene.test.ts가 이미 250줄이라 나눈다.
import { afterEach, beforeEach, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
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

async function start(agents: readonly AgentView[]) {
  const fake = fakeRenderer();
  await startOfficeScene({
    host,
    overlayHost,
    store: manualStore({ connection: "open", agents }),
    mountRenderer: () => Promise.resolve(fake.renderer),
    reducedMotion: true,
    now: () => 0,
    document,
  });
  fake.fire();
  return fake;
}

it("tick마다 setBoard가 팀 보드를 draw보다 먼저 받는다", async () => {
  const fake = await start([agent("a", { folder: "alpha" })]);
  expect(fake.setBoard).toHaveBeenCalled();
  expect(fake.setBoard.mock.lastCall?.[0].zones[0]?.name).toBe("alpha");
  const boardOrder = fake.setBoard.mock.invocationCallOrder[0] ?? Infinity;
  const drawOrder = fake.draw.mock.invocationCallOrder[0] ?? -Infinity;
  expect(boardOrder).toBeLessThan(drawOrder);
});

it("팀 5개면 숨은 팀 1이 보드로 간다", async () => {
  const fake = await start(
    ["p0", "p1", "p2", "p3", "p4"].map((folder) => agent(folder, { folder })),
  );
  expect(fake.setBoard.mock.lastCall?.[0].hiddenTeams).toBe(1);
});

it("오버레이에 팻말·넘침 DOM이 없다(Review Focus 1)", async () => {
  await start(
    ["p0", "p1", "p2", "p3", "p4"].map((folder) => agent(folder, { folder })),
  );
  for (const part of ["sign", "zone-overflow", "team-overflow"]) {
    expect(overlayHost.querySelector(`[data-part="${part}"]`), part).toBeNull();
  }
});
