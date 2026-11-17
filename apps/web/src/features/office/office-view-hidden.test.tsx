// @vitest-environment jsdom
// 장면을 다시 시작하면 숨은 팀 칩이 지난 장면 값으로 남지 않는다(최종 리뷰 G7).
// office-view.test.tsx와 같은 방식(가짜 렌더러·손 스토어), 그 파일이 차 가니 나눈다.
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import { OfficeView } from "./office-view.tsx";
import type { FakeRenderer } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

afterEach(() => {
  cleanup();
});

/** 폴더가 다른 팀 n개 — 구역이 넷이라 5개면 하나가 숨는다. */
function teams(n: number): AgentView[] {
  return Array.from({ length: n }, (_, i) =>
    agent(`p${i}`, { folder: `p${i}` }),
  );
}

/** `.summary`의 직계 칩(span)만 — 칩 안의 long·short span은 빼고 센다. */
function chipTexts(): string[] {
  const status = screen.getByRole("status");
  return [...status.children].map((c) => c.getAttribute("title") ?? "");
}

it("store가 바뀌어 장면을 다시 시작하면 숨은 팀 칩이 사라진다", async () => {
  const fakes: FakeRenderer[] = [];
  const mountRenderer = (): Promise<OfficeRenderer> => {
    const fake = fakeRenderer();
    fakes.push(fake);
    return Promise.resolve(fake.renderer);
  };
  const first = manualStore({ connection: "open", agents: teams(5) });
  const { rerender } = render(
    <OfficeView store={first} mountRenderer={mountRenderer} mode="app" />,
  );
  await act(async () => {});
  act(() => {
    fakes[0]?.fire();
  });
  expect(chipTexts()).toEqual(["숨은 팀 1"]);

  const second = manualStore({ connection: "open", agents: [] });
  rerender(
    <OfficeView store={second} mountRenderer={mountRenderer} mode="app" />,
  );
  await act(async () => {});

  expect(fakes[0]?.destroy).toHaveBeenCalledTimes(1);
  expect(chipTexts()).toEqual([]);
});
