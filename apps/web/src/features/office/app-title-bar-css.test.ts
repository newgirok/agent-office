/**
 * 제목 띠 글꼴 — Node `fs`로 `app-title-bar.module.css` 글을 직접 읽어(렌더링 없음)
 * 제목·칩 글꼴이 오버레이 글꼴(`OVERLAY_FONT_FAMILY`)과 같은지 보는 이음새 테스트
 * (`lib/render/overlay-css.test.ts`와 같은 방식). Node 타입이 필요해
 * `tsconfig.node.json`이 검사한다.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { OVERLAY_FONT_FAMILY } from "../../lib/render/overlay-font.ts";

const CSS = readFileSync(
  fileURLToPath(new URL("./app-title-bar.module.css", import.meta.url)),
  "utf8",
);

function ruleBody(selector: string): string {
  const match = new RegExp(`(?:^|\\n)\\.${selector}\\s*{([^}]*)}`).exec(CSS);
  if (match === null) throw new Error(`.${selector} 규칙 없음`);
  return match[1] ?? "";
}

it.each(["title", "chip"])(
  ".%s 글꼴이 OVERLAY_FONT_FAMILY와 같다(끝 sans-serif 대체 포함)",
  (selector) => {
    const body = ruleBody(selector);
    expect(body).toContain(`font-family: ${OVERLAY_FONT_FAMILY};`);
    expect(body).not.toMatch(/(?:^|[\s;])font:/); // 숏핸드가 글꼴을 따로 정하지 않게
  },
);
