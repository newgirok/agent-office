// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentView } from "@agent-office/shared/screen";
import type { HistoryLine } from "../../lib/office/agent-history.ts";
import { middleEllipsis } from "../../lib/render/middle-ellipsis.ts";
import { headTextMeasure, HistoryPanel } from "./history-panel.tsx";

afterEach(() => {
  cleanup();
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

function line(over: Partial<HistoryLine>): HistoryLine {
  return { at: 0, status: "working", text: "", ...over };
}

it("줄은 최신이 위, 상대 시간 글이 같이 보인다", () => {
  render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[
        line({ at: 0, text: "첫 줄" }),
        line({ at: 60_000, text: "둘째 줄" }),
      ]}
      now={60_000}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  const items = screen.getAllByRole("listitem");
  expect(items.map((el) => el.textContent)).toEqual([
    "방금둘째 줄",
    "1분 전첫 줄",
  ]);
});

it("말풍선 글이 HTML 모양이어도 텍스트 그대로 — img 태그가 안 생긴다", () => {
  const { container } = render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[line({ text: "<img src=x onerror=alert(1)>" })]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeDefined();
});

it("waiting·failed 줄에 상태색 점 — aria-label로 기다림·막힘", () => {
  render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[
        line({ at: 0, status: "waiting", text: "승인 기다림" }),
        line({ at: 1, status: "failed", text: "막힘: rate_limit" }),
        line({ at: 2, status: "done", text: "끝남" }),
      ]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  // role="img"여야 화면 읽기 도구가 이름을 읽는다(이름 없는 span의 aria-label은 무시됨).
  expect(screen.getByRole("img", { name: "기다림" })).toBeDefined();
  expect(screen.getByRole("img", { name: "막힘" })).toBeDefined();
});

it("줄이 없으면(말풍선이 아직 없음) 빈 몸 대신 안내 한 줄", () => {
  render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={() => {}}
    />,
  );

  expect(screen.getByText("아직 기록이 없어요")).toBeDefined();
});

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
    "리뷰 최근 기록",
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

  const role = screen.getByText("리드 · stage-6/web");
  expect(role).toBeDefined();
  expect(role.getAttribute("title")).toBeNull();
});

it("머리 — 좁은 칸에서 브랜치가 가운데 줄임 글로 보이고, title에 전체 이름", () => {
  const widthSpy = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockReturnValue(40);
  const fullRole = "리드 · feature/very-long-branch-name-for-stage-7";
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
  const fullRole = "리드 · feature/very-long-branch-name-for-stage-7";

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

it("Esc를 누르면 onClose", () => {
  const onClose = vi.fn();
  render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={onClose}
    />,
  );

  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("닫기 버튼을 누르면 onClose, 열릴 때 그 버튼에 포커스", () => {
  const onClose = vi.fn();
  render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={onClose}
    />,
  );

  const closeButton = screen.getByRole("button", { name: "닫기" });
  expect(document.activeElement).toBe(closeButton);
  fireEvent.click(closeButton);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("창 밖을 누르면(pointerdown) onClose", () => {
  const onClose = vi.fn();
  render(
    <div>
      <button type="button">바깥</button>
      <HistoryPanel
        agent={agent()}
        zone={null}
        lines={[]}
        now={0}
        at={{ x: 10, y: 10 }}
        onClose={onClose}
      />
    </div>,
  );

  fireEvent.pointerDown(screen.getByText("바깥"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("창 안을 누르면 onClose를 부르지 않는다", () => {
  const onClose = vi.fn();
  render(
    <HistoryPanel
      agent={agent()}
      zone={null}
      lines={[line({ text: "안쪽 글" })]}
      now={0}
      at={{ x: 10, y: 10 }}
      onClose={onClose}
    />,
  );

  fireEvent.pointerDown(screen.getByText("안쪽 글"));
  expect(onClose).not.toHaveBeenCalled();
});
