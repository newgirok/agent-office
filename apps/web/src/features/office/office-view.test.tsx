// @vitest-environment jsdom
import { StrictMode } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { OfficeRenderer } from "../../lib/render/office-renderer.ts";
import { OfficeView } from "./office-view.tsx";
import type { FakeRenderer } from "./office-scene-test-kit.ts";
import { agent, fakeRenderer, manualStore } from "./office-scene-test-kit.ts";
import stageStyles from "./office-view.module.css";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const FAILURE_TEXT = "사무실을 그리지 못했습니다. 아래 글 목록을 보세요.";

it("연결 상태 한 줄, 접힌 <details> 안의 글 목록", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "쉬는 중", status: "idle" })],
  });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
    />,
  );
  await act(async () => {});

  expect(screen.getByRole("status").textContent).toBe("연결됨");
  const details = screen.getByText("쉬는 중").closest("details");
  expect(details).not.toBeNull();
  expect(details?.open).toBe(false);
  expect(details?.querySelector("summary")?.textContent).toBe("글 목록");
});

it("badge를 주면 연결 상태 한 줄에 같이 보인다(데모 표시)", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [],
  });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
      badge="데모"
    />,
  );
  await act(async () => {});

  expect(screen.getByRole("status").textContent).toBe("연결됨 · 데모");
});

it("waiting 행이 있으면 document.title이 (기다림 1)로 시작하고, 연결 줄에도 기다림 1", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { status: "waiting", waitingReason: "permission" })],
  });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
    />,
  );
  await act(async () => {});

  expect(document.title).toBe("(기다림 1) agent-office");
  expect(screen.getByRole("status").textContent).toBe("연결됨 · 기다림 1");

  act(() => {
    store.set({ connection: "open", agents: [agent("a")] });
  });
  expect(document.title).toBe("agent-office");
});

it("앱 모드 waiting 1·failed 1 — document.title과 제목 띠에 칩 둘", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [
      agent("a", { status: "waiting", waitingReason: "permission" }),
      agent("b", { status: "failed" }),
    ],
  });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
      mode="app"
    />,
  );
  await act(async () => {});

  expect(document.title).toBe("(기다림 1 · 막힘 1) 에이전트 사무실");
  const titleBar = document.querySelector("header");
  expect(titleBar?.querySelectorAll('[role="status"] > span')).toHaveLength(2);
});

it("mode='app'이면 연결 줄·글 목록 없이 사무실만, aria-label을 갖는다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents: [] });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
      mode="app"
    />,
  );
  await act(async () => {});

  // 브라우저 모드의 연결 줄(<p role="status">)은 없다 — 제목 띠 칩 영역(<span
  // role="status">, 빈 배열이라 칩 0개)과는 다른 자리.
  expect(document.querySelector('p[role="status"]')).toBeNull();
  expect(document.querySelector("details")).toBeNull();
  expect(screen.getByLabelText("에이전트 사무실")).toBeDefined();
  expect(screen.queryByText("다시 연결 중")).toBeNull();
});

it("mode='app'에서 연결이 끊기면 '다시 연결 중' 글자, 연결되면 사라진다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({ connection: "reconnecting", agents: [] });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
      mode="app"
    />,
  );
  await act(async () => {});

  expect(screen.getByText("다시 연결 중").textContent).toBe("다시 연결 중");

  act(() => {
    store.set({ connection: "open", agents: [] });
  });
  expect(screen.queryByText("다시 연결 중")).toBeNull();
});

it("mode='app' 마운트 때 body 여백을 0으로, 언마운트 뒤 이전 값으로 되돌린다", async () => {
  document.body.style.margin = "8px";
  const fake = fakeRenderer();
  const store = manualStore({ connection: "open", agents: [] });
  const { unmount } = render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
      mode="app"
    />,
  );
  await act(async () => {});

  expect(document.body.style.margin).toBe("0px"); // jsdom이 "0"을 "0px"로 정규화

  unmount();
  expect(document.body.style.margin).toBe("8px");
  document.body.style.margin = "";
});

it("mountRenderer가 던지면 에러 경계 문구와 글 목록이 보인다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { bubble: "쉬는 중", status: "idle" })],
  });
  render(
    <OfficeView
      store={store}
      mountRenderer={() => {
        throw new Error("WebGL 없음");
      }}
    />,
  );

  expect(await screen.findByText(FAILURE_TEXT)).toBeDefined();
  expect(screen.getByText("쉬는 중")).toBeDefined();
  expect(document.querySelector("details")).toBeNull();
});

it("StrictMode 이중 마운트 — 먼저 끝난 렌더러는 한 번 destroy, 남은 하나만 살아 있다", async () => {
  const fakes: FakeRenderer[] = [];
  const resolvers: (() => void)[] = [];
  const mountRenderer = () => {
    const fake = fakeRenderer();
    fakes.push(fake);
    return new Promise<OfficeRenderer>((resolve) => {
      resolvers.push(() => {
        resolve(fake.renderer);
      });
    });
  };
  const store = manualStore({ connection: "open", agents: [agent("a")] });
  const { unmount } = render(
    <StrictMode>
      <OfficeView store={store} mountRenderer={mountRenderer} />
    </StrictMode>,
  );

  for (const resolve of resolvers) resolve();
  await act(async () => {});

  expect(fakes).toHaveLength(2);
  expect(fakes[0]?.destroy).toHaveBeenCalledTimes(1);
  expect(fakes[0]?.callbacks).toHaveLength(0);
  expect(fakes[1]?.destroy).not.toHaveBeenCalled();
  expect(fakes[1]?.callbacks).toHaveLength(1);

  unmount();
  expect(fakes[1]?.destroy).toHaveBeenCalledTimes(1);
});

it("Task B3 — 이름표 click으로 기록 창이 열리고, 그 에이전트가 사라지면 창도 닫힌다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [
      agent("a", {
        folder: "my-app",
        status: "waiting",
        waitingReason: "permission",
      }),
    ],
  });
  const { container } = render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
    />,
  );
  await act(async () => {});
  fake.fire();

  const button = container.querySelector('[data-agent-key="a"]');
  expect(button).not.toBeNull();
  fireEvent.click(button as Element);

  expect(screen.getByRole("dialog")).toBeDefined();
  expect(screen.getByText("my-app")).toBeDefined();

  act(() => {
    store.set({ connection: "open", agents: [] });
  });

  expect(screen.queryByRole("dialog")).toBeNull();
});

it("Task B3 — 빈 바닥을 누르면 열린 기록 창이 닫힌다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a")],
  });
  const { container } = render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
    />,
  );
  await act(async () => {});
  fake.fire();

  const button = container.querySelector('[data-agent-key="a"]');
  fireEvent.click(button as Element);
  expect(screen.getByRole("dialog")).toBeDefined();

  const stage = container.querySelector(`.${stageStyles.stage}`);
  expect(stage).not.toBeNull();
  // 캐릭터 상자에서 한참 떨어진 좌표 — 어떤 fit이어도 빈 바닥으로 본다(office-pick.ts).
  fireEvent.click(stage as Element, { clientX: -5000, clientY: -5000 });

  expect(screen.queryByRole("dialog")).toBeNull();
});

it("Task B3 — 사라진 뒤 같은 key가 다시 나타나도 기록 창이 저절로 다시 열리지 않는다", async () => {
  const fake = fakeRenderer();
  const store = manualStore({
    connection: "open",
    agents: [agent("a", { folder: "my-app" })],
  });
  const { container } = render(
    <OfficeView
      store={store}
      mountRenderer={() => Promise.resolve(fake.renderer)}
    />,
  );
  await act(async () => {});
  fake.fire();

  const button = container.querySelector('[data-agent-key="a"]');
  fireEvent.click(button as Element);
  expect(screen.getByRole("dialog")).toBeDefined();

  act(() => {
    store.set({ connection: "open", agents: [] });
  });
  expect(screen.queryByRole("dialog")).toBeNull();

  // 같은 key("a")가 나중에 다시 나타나도(예: 세션 재개) 누르지 않은 이상 다시 안 열린다.
  act(() => {
    store.set({
      connection: "open",
      agents: [agent("a", { folder: "my-app" })],
    });
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});
