/**
 * 창 가장자리 비네트(8단계 설계 §2) — Node `fs`로 `office-view.module.css` 글을 직접 읽는다
 * (jsdom은 CSS를 안 그려 가상 요소·쌓임을 못 본다, `history-panel-css.test.ts`와 같은 방식).
 * 비네트는 캔버스 위·오버레이 아래의 고정 CSS 층 하나이고 누르기를 통과시킨다 — 3D 장면에
 * 화면 전체 투명 판을 두지 않는다(시제품 성능 원인 후보). Node 타입이 필요해
 * `tsconfig.node.json`이 검사한다.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const CSS = readFileSync(
  fileURLToPath(new URL("./office-view.module.css", import.meta.url)),
  "utf8",
);

function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.:]/g, (c) => `\\${c}`);
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*{([^}]*)}`).exec(CSS);
  if (match === null) throw new Error(`${selector} 규칙 없음`);
  return match[1] ?? "";
}

it(".stage::before가 비네트 — 사무실 영역 전체를 덮고 누르기는 통과", () => {
  const body = ruleBody(".stage::before");
  expect(body).toContain('content: "";');
  expect(body).toContain("position: absolute;");
  expect(body).toContain("inset: 0;");
  expect(body).toContain("pointer-events: none;");
  expect(body).toMatch(/background: radial-gradient\(/);
});

it("비네트는 오버레이(z-index 1)·기록 창 아래 — z-index를 주지 않는다", () => {
  expect(ruleBody(".stage::before")).not.toContain("z-index");
  expect(ruleBody(".overlay")).toContain("z-index: 1;");
});

it("가운데는 투명 — 방 안은 어둡게 하지 않고 가장자리만", () => {
  const body = ruleBody(".stage::before");
  expect(body).toMatch(/radial-gradient\([^;]*transparent \d+%/);
});
