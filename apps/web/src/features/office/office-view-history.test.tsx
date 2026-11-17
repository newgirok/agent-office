// @vitest-environment jsdom
// 기록 창을 실제 사무실 화면(장면 click 판정 포함)에 붙여 본다 — 최종 리뷰 I-1·I-2.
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
import type { CharacterFrame } from "../../lib/render/director.ts";
import { footPoint, headPoint } from "../../lib/render/overlay-points.ts";
import { fitView } from "../../lib/render/view-fit.ts";
import { OfficeView } from "./office-view.tsx";
import type { FakeRenderer } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";
import stageStyles from "./office-view.module.css";

/** 사무실 영역 크기 — jsdom은 배치를 안 하니 모든 요소의 client 크기를 이 값으로 둔다. */
let area = { width: 960, height: 576 };
/** 기록 창(role=dialog)이 배치된 뒤의 실제 크기 흉내. */
let panelSize = { width: 288, height: 120 };

function isDialog(el: Element): boolean {
  return el.getAttribute("role") === "dialog";
}

beforeEach(() => {
  area = { width: 960, height: 576 };
  panelSize = { width: 288, height: 120 };
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    () => area.width,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    () => area.height,
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return isDialog(this) ? panelSize.width : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return isDialog(this) ? panelSize.height : 0;
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(agents: AgentView[]): Promise<{
  fake: FakeRenderer;
  stage: HTMLElement;
  container: HTMLElement;
}> {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents });
  const { container } = render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
    />,
  );
  await act(async () => {});
  act(() => {
    fake.fire();
  });
  const stage = container.querySelector<HTMLElement>(`.${stageStyles.stage}`);
  if (stage === null) throw new Error("stage 없음");
  return { fake, stage, container };
}

function frameOf(fake: FakeRenderer, key: string): CharacterFrame {
  const frame = fake.draw.mock.lastCall?.[0].find((f) => f.key === key);
  if (frame === undefined) throw new Error(`${key} 프레임이 없다`);
  return frame;
}

/** 캐릭터 몸 가운데(머리~발) — jsdom의 offsetX/Y는 clientX/Y와 같다. */
function bodyPoint(frame: CharacterFrame) {
  const fit = fitView(area.width, area.height);
  const head = headPoint(frame, fit);
  const foot = footPoint(frame, fit);
  return { clientX: foot.x, clientY: Math.round((head.y + foot.y) / 2) };
}

function dialog(): HTMLElement {
  return screen.getByRole("dialog");
}

const TWO = [
  agent("a", { folder: "alpha-app" }),
  agent("b", { folder: "beta-app" }),
];

it("I-1 — 기록 창 안의 글을 누르면(좌표가 빈 바닥이어도) 창이 그대로 열려 있다", async () => {
  const { container } = await mount(TWO);
  fireEvent.click(container.querySelector('[data-agent-key="a"]') as Element);
  expect(dialog().textContent).toContain("alpha-app");

  fireEvent.click(screen.getByText("alpha-app"), {
    clientX: -5000,
    clientY: -5000,
  });

  expect(dialog().textContent).toContain("alpha-app");
});

it("I-1 — 기록 창 안을 누른 좌표가 다른 캐릭터 몸이어도 다른 에이전트로 안 바뀐다", async () => {
  const { container, fake } = await mount(TWO);
  fireEvent.click(container.querySelector('[data-agent-key="a"]') as Element);

  fireEvent.click(screen.getByText("alpha-app"), bodyPoint(frameOf(fake, "b")));

  expect(dialog().textContent).toContain("alpha-app");
  expect(dialog().textContent).not.toContain("beta-app");
});

it("I-1 — 창 안에서 시작해 밖에서 끝난 끌기(글 고르기)도 창을 닫거나 바꾸지 않는다", async () => {
  const { container, fake, stage } = await mount(TWO);
  fireEvent.click(container.querySelector('[data-agent-key="a"]') as Element);

  // 창 안 pointerdown → 창 밖 pointerup이면 click은 둘의 공통 조상(stage)에서 난다.
  fireEvent.pointerDown(screen.getByText("alpha-app"));
  fireEvent.click(stage, { ...bodyPoint(frameOf(fake, "b")), detail: 1 });

  expect(dialog().textContent).toContain("alpha-app");
});

it("I-1 — 창 안을 누른 뒤에도 창 밖 캐릭터 몸을 누르면 그 에이전트로 바뀐다", async () => {
  const { container, fake, stage } = await mount(TWO);
  fireEvent.click(container.querySelector('[data-agent-key="a"]') as Element);
  fireEvent.click(screen.getByText("alpha-app"));

  fireEvent.pointerDown(stage);
  fireEvent.click(stage, bodyPoint(frameOf(fake, "b")));

  expect(dialog().textContent).toContain("beta-app");
});

it("I-1 — 창 안에서 누른 뒤 키보드로 다른 이름표를 누르면(detail 0) 그 에이전트로 바뀐다", async () => {
  const { container } = await mount(TWO);
  fireEvent.click(container.querySelector('[data-agent-key="a"]') as Element);
  fireEvent.pointerDown(screen.getByText("alpha-app"));

  fireEvent.click(container.querySelector('[data-agent-key="b"]') as Element);

  expect(dialog().textContent).toContain("beta-app");
});

/** 창이 사무실 영역(8px 안쪽 여백) 안에 다 드는지. */
function expectInsideArea(el: HTMLElement): void {
  const left = Number.parseFloat(el.style.left);
  const top = Number.parseFloat(el.style.top);
  expect(left).toBeGreaterThanOrEqual(8);
  expect(top).toBeGreaterThanOrEqual(8);
  expect(left + panelSize.width).toBeLessThanOrEqual(area.width - 8);
  expect(top + panelSize.height).toBeLessThanOrEqual(area.height - 8);
}

it("I-2 — 최소 창(사무실 480×288)에서 창이 사무실 높이만큼 커도 잰 크기로 사무실 안에 둔다", async () => {
  area = { width: 480, height: 288 };
  panelSize = { width: 288, height: 272 }; // max-height: calc(100% − 16px)까지 찬 창
  const { fake, stage } = await mount([
    agent("a", { folder: "alpha-app", bubble: "긴 설명 ".repeat(10) }),
  ]);

  fireEvent.click(stage, bodyPoint(frameOf(fake, "a")));

  expectInsideArea(dialog());
});

it("I-2 — 줄이 없을 때(안내 한 줄)도 잰 크기로 둔다", async () => {
  panelSize = { width: 288, height: 64 };
  const { fake, stage } = await mount([agent("a", { folder: "alpha-app" })]);

  fireEvent.click(stage, bodyPoint(frameOf(fake, "a")));

  expect(dialog().textContent).toContain("아직 기록이 없어요");
  expectInsideArea(dialog());
});

it("I-2 — 긴 줄이 접혀 창이 커지면(ResizeObserver) 다시 재서 사무실 안으로 올린다", async () => {
  const observed: { callback: () => void; target: Element }[] = [];
  vi.stubGlobal("ResizeObserver", function (callback: () => void) {
    return {
      observe: (target: Element) => observed.push({ callback, target }),
      disconnect: () => {},
    };
  });
  area = { width: 480, height: 288 };
  panelSize = { width: 288, height: 64 };
  const { fake, stage } = await mount([agent("a", { folder: "alpha-app" })]);
  fireEvent.click(stage, bodyPoint(frameOf(fake, "a")));
  expectInsideArea(dialog());

  panelSize = { width: 288, height: 272 }; // 같은 줄 수, 줄바꿈만 늘어남
  act(() => {
    for (const o of observed) if (isDialog(o.target)) o.callback();
  });

  expectInsideArea(dialog());
});

it("키보드로 다른 이름표에 옮겨 창을 바꾼 뒤 Esc로 닫으면 지금 창을 연 이름표로 포커스가 돌아간다", async () => {
  const { container } = await mount(TWO);
  const tagA = container.querySelector<HTMLElement>('[data-agent-key="a"]');
  const tagB = container.querySelector<HTMLElement>('[data-agent-key="b"]');
  if (tagA === null || tagB === null) throw new Error("이름표 없음");

  tagA.focus();
  fireEvent.click(tagA); // Enter
  expect(document.activeElement).toBe(screen.getByLabelText("닫기"));

  tagB.focus(); // Tab으로 B 이름표까지
  fireEvent.click(tagB); // Enter
  expect(dialog().textContent).toContain("beta-app");
  expect(document.activeElement).toBe(screen.getByLabelText("닫기"));

  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(tagB);
});

it("마우스로 창을 열고 닫기 버튼을 누르면 처음 연 이름표로 포커스가 돌아간다", async () => {
  const { container } = await mount(TWO);
  const tagA = container.querySelector<HTMLElement>('[data-agent-key="a"]');
  if (tagA === null) throw new Error("이름표 없음");

  tagA.focus();
  fireEvent.click(tagA);
  fireEvent.click(screen.getByLabelText("닫기"));

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(tagA);
});
