/**
 * 기록 창 머리 — 역할·브랜치·프로젝트 이름(설계 §3.4 가운데 줄임, 최종 리뷰 M4 화면 읽기
 * 이름). `history-panel.test.tsx`가 250줄을 넘어 머리 테스트만 나눴다.
 */

// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import { middleEllipsis } from "../../lib/render/middle-ellipsis.ts";
import { headTextMeasure } from "./history-head-text.tsx";
import { HistoryPanel } from "./history-panel.tsx";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function agent(over: Partial<AgentView> = {}): AgentView {
  return {
    key: "a",
    sessionId: "a",
    agentId: "sub-1",
    agentType: "general-purpose",
    folder: "agent-office",
    branch: null,
    status: "working",
    waitingReason: null,
    activity: "edit",
    bubble: "",
    updatedAt: 0,
    latencyMs: null,
    ...over,
  };
}

it("머리 — 서브는 역할 글만, agent.folder, 상태 말", () => {
  render(
    <HistoryPanel
      agent={agent({
        agentId: "sub-1",
        agentType: "reviewer",
        folder: "my-app",
        status: "waiting",
      })}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  expect(screen.getByRole("dialog").getAttribute("aria-label")).toBe(
    "리뷰어 최근 기록",
  );
  expect(screen.getByText("my-app")).toBeDefined();
  expect(screen.getByText("기다림")).toBeDefined();
});

it("머리 — 리드는 역할 글에 branch를 ' · '로 덧붙인다, 안 줄였으면 title 없음", () => {
  render(
    <HistoryPanel
      agent={agent({ agentId: null, agentType: null, branch: "stage-6/web" })}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  const role = screen.getByText("팀장 · stage-6/web");
  expect(role).toBeDefined();
  expect(role.getAttribute("title")).toBeNull();
});

it("머리 — 좁은 칸에서 브랜치가 가운데 줄임 글로 보이고, title에 전체 이름", () => {
  const widthSpy = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockReturnValue(40);
  const fullRole = "팀장 · feature/very-long-branch-name-for-stage-7";
  const measure = headTextMeasure();
  const expected = middleEllipsis(fullRole, 40, (s) => measure(s, true));

  render(
    <HistoryPanel
      agent={agent({
        agentId: null,
        agentType: null,
        branch: "feature/very-long-branch-name-for-stage-7",
      })}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  expect(expected).not.toBe(fullRole);
  const role = screen.getByText(expected);
  expect(role.getAttribute("title")).toBe(fullRole);

  widthSpy.mockRestore();
});

it("머리 — 넓은 칸이면 가운데 줄임 없이 그대로, title도 없음", () => {
  const widthSpy = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockReturnValue(1000);
  const fullRole = "팀장 · feature/very-long-branch-name-for-stage-7";

  render(
    <HistoryPanel
      agent={agent({
        agentId: null,
        agentType: null,
        branch: "feature/very-long-branch-name-for-stage-7",
      })}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  const role = screen.getByText(fullRole);
  expect(role.getAttribute("title")).toBeNull();

  widthSpy.mockRestore();
});

it("머리 — 줄였으면 화면 읽기 도구는 전체 이름을 읽는다(M4): 줄인 글은 aria-hidden, 전체 글은 눈에만 숨김", () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(40);
  const branch = "feature/very-long-branch-name-for-stage-7";
  const fullRole = `팀장 · ${branch}`;
  const folder = "agent-office-with-a-long-folder-name";

  render(
    <HistoryPanel
      agent={agent({ agentId: null, agentType: null, branch, folder })}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  for (const full of [fullRole, folder]) {
    // 전체 글이 DOM에 있고, aria-hidden 조상 밑이 아니다(화면 읽기 도구가 읽는 글).
    const fullEl = screen.getByText(full);
    expect(fullEl.closest("[aria-hidden='true']")).toBeNull();
    // 같은 칸의 줄인 글은 눈에만 보이고 화면 읽기에선 빠진다 — 같은 말 두 번이 안 되게.
    const cell = fullEl.parentElement;
    const shown = cell?.querySelector("[aria-hidden='true']");
    expect(shown?.textContent).toContain("…");
    expect(shown?.getAttribute("title")).toBe(full);
  }
});

it("머리 — 안 줄였으면 글 하나뿐(눈에만 숨긴 사본 없음)", () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
  const { container } = render(
    <HistoryPanel
      agent={agent({ agentId: null, agentType: null, branch: "stage-7/web" })}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  expect(screen.getAllByText("팀장 · stage-7/web")).toHaveLength(1);
  expect(container.querySelector("[aria-hidden='true']")).toBeNull();
});
