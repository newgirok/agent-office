/**
 * 기록 창 높이 규칙 — Node `fs`로 `history-panel.module.css` 글을 직접 읽는다(jsdom은 배치를
 * 안 해 max-height·스크롤을 못 본다, `app-title-bar-css.test.ts`와 같은 방식). 창은 사무실
 * 높이 안에 묶이고, 넘치면 몸만 스크롤한다(설계 §3.3, 최종 리뷰 I-2). Node 타입이 필요해
 * `tsconfig.node.json`이 검사한다.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const CSS = readFileSync(
  fileURLToPath(new URL("./history-panel.module.css", import.meta.url)),
  "utf8",
);

function ruleBody(selector: string): string {
  const match = new RegExp(`(?:^|\\n)\\.${selector}\\s*{([^}]*)}`).exec(CSS);
  if (match === null) throw new Error(`.${selector} 규칙 없음`);
  return match[1] ?? "";
}

it(".panel은 사무실 높이 − 16px에 묶인 세로 flex", () => {
  const body = ruleBody("panel");
  expect(body).toContain("max-height: calc(100% - 16px);");
  expect(body).toContain("display: flex;");
  expect(body).toContain("flex-direction: column;");
});

it(".head는 줄지 않고, .body가 줄어들며 넘치면 스크롤", () => {
  expect(ruleBody("head")).toContain("flex: none;");
  const body = ruleBody("body");
  expect(body).toContain("min-height: 0;");
  expect(body).toContain("overflow-y: auto;");
});

it(".srOnly는 눈에만 숨긴다(display: none이 아님 — 화면 읽기 도구는 읽는다, 최종 리뷰 M4)", () => {
  const body = ruleBody("srOnly");
  expect(body).toContain("position: absolute;");
  expect(body).toContain("clip-path: inset(50%);");
  expect(body).not.toContain("display: none");
});
