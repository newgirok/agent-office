// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { APP_TITLE, AppTitleBar } from "./app-title-bar.tsx";
import styles from "./app-title-bar.module.css";
import { OfficeView } from "./office-view.tsx";
import { fakeRenderer, manualStore } from "./office-scene-test-kit.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function renderOffice(mode: "app" | "browser"): Promise<void> {
  const fake = fakeRenderer();
  render(
    <OfficeView
      store={manualStore({ connection: "open", agents: [] })}
      mountRenderer={() => Promise.resolve(fake.renderer)}
      mode={mode}
    />,
  );
  await act(async () => {});
}

function titleBar(): HTMLElement {
  const bar = screen.getByText(APP_TITLE).closest("header");
  if (bar === null) throw new Error("제목 표시줄 없음");
  return bar;
}

it("앱 모드에는 제목 표시줄 — 제목 글은 '에이전트 사무실', 자식은 텍스트 노드뿐(S5)", async () => {
  await renderOffice("app");

  const title = screen.getByText(APP_TITLE);
  expect(title.textContent).toBe("에이전트 사무실");
  expect(title.childNodes.length).toBeGreaterThan(0);
  for (const node of title.childNodes) {
    expect(node.nodeType).toBe(Node.TEXT_NODE);
  }
  // 띠는 사무실 영역(aria-label)의 형제 — 사무실 위에 겹쳐 뜨지 않는다.
  const office = screen.getByLabelText("에이전트 사무실");
  expect(office.contains(titleBar())).toBe(false);
});

it("브라우저 모드에는 제목 표시줄이 없다(지금 그대로)", async () => {
  await renderOffice("browser");

  expect(screen.queryByText(APP_TITLE)).toBeNull();
  expect(document.querySelector("header")).toBeNull();
});

it("아이콘은 트레이 'none'(빈 책상) 16×16 그림 그대로 — 채운 픽셀 36개", () => {
  render(<AppTitleBar summary={[]} />);

  const svg = titleBar().querySelector("svg");
  expect(svg?.getAttribute("viewBox")).toBe("0 0 16 16");
  let filled = 0;
  for (const rect of svg?.querySelectorAll("rect") ?? []) {
    filled +=
      Number(rect.getAttribute("width")) * Number(rect.getAttribute("height"));
  }
  expect(filled).toBe(36);
});

it("창이 포커스를 잃으면(blur) 비활성 클래스, 다시 얻으면(focus) 해제", () => {
  const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(true);
  render(<AppTitleBar summary={[]} />);
  const inactive = styles.inactive ?? "";
  expect(inactive).not.toBe("");
  expect(titleBar().classList.contains(inactive)).toBe(false);

  hasFocus.mockReturnValue(false);
  act(() => {
    window.dispatchEvent(new Event("blur"));
  });
  expect(titleBar().classList.contains(inactive)).toBe(true);

  hasFocus.mockReturnValue(true);
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(titleBar().classList.contains(inactive)).toBe(false);
});

it("첫 렌더 땐 포커스가 없었어도 리스너를 붙일 때 포커스가 있으면 활성(숨긴 채 그린 뒤 보이는 창)", () => {
  vi.spyOn(document, "hasFocus")
    .mockReturnValueOnce(false)
    .mockReturnValue(true);
  render(<AppTitleBar summary={[]} />);

  expect(titleBar().classList.contains(styles.inactive ?? "")).toBe(false);
});
