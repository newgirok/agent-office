// @vitest-environment jsdom
// 장면을 다시 시작하면 숨은 팀 칩이 지난 장면 값으로 남지 않는다(최종 리뷰 G7).
// office-view.test.tsx와 같은 방식(가짜 렌더러·손 스토어), 그 파일이 차 가니 나눈다.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import overlayStyles from "../../lib/render/overlay.module.css";
import { OfficeView } from "./office-view.tsx";
import type { FakeRenderer } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

// 선택 테두리 테스트(아래 B3)는 이름표가 숨지 않아야 해 기본 창(960×576, 작은 창
// 문턱 위)을 jsdom에 흉내 낸다 — office-view-history.test.tsx와 같은 방식.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    () => 960,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    () => 576,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** 폴더가 다른 팀 n개 — 구역이 넷이라 5개면 하나가 숨는다. */
function teams(n: number): AgentView[] {
  return Array.from({ length: n }, (_, i) =>
    agent(`p${i}`, { folder: `p${i}` }),
  );
}

/** `.summary`의 직계 칩(span)마다 긴 글(첫 자식, Task B3부터 title은 짧은 글 쪽에만). */
function chipTexts(): string[] {
  const status = screen.getByRole("status");
  return [...status.children].map((c) => c.children[0]?.textContent ?? "");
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

/** 이름표(label)가 선택 표시(.selected)를 받았는지. */
function isSelected(container: HTMLElement, key: string): boolean {
  const label = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="label"]`,
  );
  return (
    label !== null &&
    label.className.split(" ").includes(overlayStyles.selected ?? "")
  );
}

it("Task B3 — 기록 창이 열린 채 store가 바뀌어 장면이 다시 만들어지면 새 장면에도 선택 테두리가 돌아온다", async () => {
  const fakes: FakeRenderer[] = [];
  const mountRenderer = (): Promise<OfficeRenderer> => {
    const fake = fakeRenderer();
    fakes.push(fake);
    return Promise.resolve(fake.renderer);
  };
  const first = manualStore({
    connection: "open",
    agents: [agent("a", { folder: "my-app" })],
  });
  const { container, rerender } = render(
    <OfficeView store={first} mountRenderer={mountRenderer} />,
  );
  await act(async () => {});
  act(() => {
    fakes[0]?.fire();
  });

  const button = container.querySelector('[data-agent-key="a"]');
  fireEvent.click(button as Element);
  expect(isSelected(container, "a")).toBe(true);

  const second = manualStore({
    connection: "open",
    agents: [agent("a", { folder: "my-app" })],
  });
  rerender(<OfficeView store={second} mountRenderer={mountRenderer} />);
  await act(async () => {});
  act(() => {
    fakes[1]?.fire();
  });

  expect(isSelected(container, "a")).toBe(true);
});
