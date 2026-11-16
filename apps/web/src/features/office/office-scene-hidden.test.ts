// @vitest-environment jsdom
// office-scene이 보드의 숨은 팀 수를 onHiddenTeams로 알리는지 — 바뀔 때만(Task 15).
// office-scene.test.ts가 이미 250줄이라 나눈다(office-scene-board.test.ts와 같은 방식).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { NO_HIDDEN_TEAMS } from "../../lib/office/office-summary.ts";
import { startOfficeScene } from "./office-scene.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";
import type { ManualStore } from "./office-scene-test-kit.ts";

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

function teamAgents(n: number, over: Partial<AgentView> = {}): AgentView[] {
  return Array.from({ length: n }, (_, i) =>
    agent(`p${i}`, { folder: `p${i}`, ...over }),
  );
}

async function start(store: ManualStore, onHiddenTeams: (h: unknown) => void) {
  const fake = fakeRenderer();
  await startOfficeScene({
    host,
    overlayHost,
    store,
    mountRenderer: () => Promise.resolve(fake.renderer),
    reducedMotion: true,
    now: () => 0,
    document,
    onHiddenTeams,
  });
  return fake;
}

it("팀 5개(모두 일함) — tick 뒤 onHiddenTeams가 {count:1, waiting:false}로 한 번", async () => {
  const onHiddenTeams = vi.fn();
  const store = manualStore({ connection: "open", agents: teamAgents(5) });
  const fake = await start(store, onHiddenTeams);

  fake.fire();
  expect(onHiddenTeams).toHaveBeenCalledTimes(1);
  expect(onHiddenTeams).toHaveBeenLastCalledWith({ count: 1, waiting: false });

  fake.fire();
  expect(onHiddenTeams).toHaveBeenCalledTimes(1);
});

it("팀 5개 모두 기다림 — 숨은 팀도 기다림이라 waiting:true", async () => {
  const onHiddenTeams = vi.fn();
  const store = manualStore({
    connection: "open",
    agents: teamAgents(5, { status: "waiting", waitingReason: "permission" }),
  });
  const fake = await start(store, onHiddenTeams);

  fake.fire();
  expect(onHiddenTeams).toHaveBeenLastCalledWith({ count: 1, waiting: true });
});

it("팀이 빠져 숨은 팀이 0이 되면 NO_HIDDEN_TEAMS로 알린다", async () => {
  const onHiddenTeams = vi.fn();
  const store = manualStore({ connection: "open", agents: teamAgents(5) });
  const fake = await start(store, onHiddenTeams);
  fake.fire();
  expect(onHiddenTeams).toHaveBeenLastCalledWith({ count: 1, waiting: false });

  store.set({ connection: "open", agents: teamAgents(4) });
  fake.fire();
  expect(onHiddenTeams).toHaveBeenLastCalledWith(NO_HIDDEN_TEAMS);
});
