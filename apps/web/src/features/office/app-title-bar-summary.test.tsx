// @vitest-environment jsdom
// 제목 띠 칩(summary) — app-title-bar.test.tsx가 이미 꽉 찼으니 새 파일로 나눈다.
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AppTitleBar } from "./app-title-bar.tsx";
import styles from "./app-title-bar.module.css";

afterEach(() => {
  cleanup();
});

it("칩 글이 순서대로, 자식은 텍스트 노드뿐(S5), kind별 클래스", () => {
  render(
    <AppTitleBar
      summary={[
        { kind: "waiting", text: "기다림 2" },
        { kind: "failed", text: "막힘 1" },
        { kind: "hidden-waiting", text: "숨은 팀 2(기다림)" },
      ]}
    />,
  );

  const status = screen.getByRole("status");
  const chips = status.querySelectorAll("span");
  expect(chips).toHaveLength(3);
  expect([...chips].map((c) => c.textContent)).toEqual([
    "기다림 2",
    "막힘 1",
    "숨은 팀 2(기다림)",
  ]);
  for (const chip of chips) {
    expect(chip.childNodes).toHaveLength(1);
    expect(chip.childNodes[0]?.nodeType).toBe(Node.TEXT_NODE);
  }
  expect(chips[0]?.className).toContain(styles.chipWaiting);
  expect(chips[1]?.className).toContain(styles.chipFailed);
  expect(chips[2]?.className).toContain(styles.chipHiddenWaiting);
});

it("summary가 hidden kind면 chipHidden 클래스", () => {
  render(<AppTitleBar summary={[{ kind: "hidden", text: "숨은 팀 1" }]} />);
  const chip = screen.getByRole("status").querySelector("span");
  expect(chip?.className).toContain(styles.chipHidden);
});

it("summary가 빈 배열이면 칩 0개, 상태 영역은 있다", () => {
  render(<AppTitleBar summary={[]} />);
  const status = screen.getByRole("status");
  expect(status.querySelectorAll("span")).toHaveLength(0);
});
