// @vitest-environment jsdom
// 제목 띠 칩(summary) — app-title-bar.test.tsx가 이미 꽉 찼으니 새 파일로 나눈다.
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AppTitleBar } from "./app-title-bar.tsx";
import styles from "./app-title-bar.module.css";

afterEach(() => {
  cleanup();
});

/** `.summary`의 직계 자식만 — 칩 안의 long·short span은 빼고 센다. */
function chipsOf(status: HTMLElement): HTMLElement[] {
  return [...status.children].filter(
    (el): el is HTMLElement => el instanceof HTMLElement,
  );
}

it("칩마다 긴 글·짧은 글 두 span, 자식은 텍스트 노드뿐(S5), kind별 클래스, title·aria-label은 긴 글", () => {
  render(
    <AppTitleBar
      summary={[
        { kind: "waiting", text: "기다림 2", short: "!2" },
        { kind: "failed", text: "막힘 1", short: "×1" },
        {
          kind: "hidden-waiting",
          text: "숨은 팀 2(기다림)",
          short: "!+2팀",
        },
      ]}
    />,
  );

  const status = screen.getByRole("status");
  const chips = chipsOf(status);
  expect(chips).toHaveLength(3);
  const expected = [
    { text: "기다림 2", short: "!2" },
    { text: "막힘 1", short: "×1" },
    { text: "숨은 팀 2(기다림)", short: "!+2팀" },
  ];
  chips.forEach((chip, i) => {
    const part = expected[i];
    if (part === undefined) throw new Error("fixture 길이 불일치");
    expect(chip.getAttribute("title")).toBe(part.text);
    expect(chip.getAttribute("aria-label")).toBe(part.text);
    const inner = [...chip.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );
    expect(inner).toHaveLength(2);
    for (const span of inner) {
      expect(span.childNodes).toHaveLength(1);
      expect(span.childNodes[0]?.nodeType).toBe(Node.TEXT_NODE);
    }
    expect(inner[0]?.textContent).toBe(part.text);
    expect(inner[1]?.textContent).toBe(part.short);
  });
  expect(chips[0]?.className).toContain(styles.chipWaiting);
  expect(chips[1]?.className).toContain(styles.chipFailed);
  expect(chips[2]?.className).toContain(styles.chipHiddenWaiting);
});

it("summary가 hidden kind면 chipHidden 클래스", () => {
  render(
    <AppTitleBar
      summary={[{ kind: "hidden", text: "숨은 팀 1", short: "+1팀" }]}
    />,
  );
  const chip = chipsOf(screen.getByRole("status"))[0];
  expect(chip?.className).toContain(styles.chipHidden);
});

it("summary가 빈 배열이면 칩 0개, 상태 영역은 있다", () => {
  render(<AppTitleBar summary={[]} />);
  const status = screen.getByRole("status");
  expect(chipsOf(status)).toHaveLength(0);
});
