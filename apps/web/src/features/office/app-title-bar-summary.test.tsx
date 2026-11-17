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

it("칩마다 긴 글·짧은 글 두 span, 자식은 텍스트 노드뿐(S5), kind별 클래스, title은 짧은 글 쪽에만(Task B3 — 긴 글이 보이는 단계의 중복 방지)", () => {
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
    // 칩(wrapper)에는 title을 두지 않는다 — 긴 글이 보이는 단계에서 같은 말이
    // 툴팁으로 또 뜨는 중복을 없앤다(Task B3).
    expect(chip.hasAttribute("title")).toBe(false);
    // 역할 없는 span의 aria-label은 화면 읽기 도구가 무시한다(ARIA 1.2) — 대신 긴 글을 읽히고
    // 짧은 글은 숨긴다(짧은 글 단계에서 긴 글은 CSS로 눈에만 숨김, app-title-bar-css.test).
    expect(chip.hasAttribute("aria-label")).toBe(false);
    const inner = [...chip.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );
    expect(inner).toHaveLength(2);
    for (const span of inner) {
      expect(span.childNodes).toHaveLength(1);
      expect(span.childNodes[0]?.nodeType).toBe(Node.TEXT_NODE);
    }
    expect(inner[0]?.textContent).toBe(part.text);
    expect(inner[0]?.hasAttribute("aria-hidden")).toBe(false);
    expect(inner[0]?.hasAttribute("title")).toBe(false);
    expect(inner[1]?.textContent).toBe(part.short);
    expect(inner[1]?.getAttribute("aria-hidden")).toBe("true");
    // 짧은 글 쪽에만 title(=긴 글) — 짧은 글이 CSS로 보이는 단계에서만 그 요소가
    // 호버 대상이 되므로 긴 글이 보이는 단계에서는 자연히 툴팁이 뜨지 않는다.
    expect(inner[1]?.getAttribute("title")).toBe(part.text);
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
