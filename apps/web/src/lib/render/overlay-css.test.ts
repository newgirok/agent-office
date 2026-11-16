/**
 * 이름표 왼쪽 띠 색 — Node `fs`로 `overlay.module.css` 글을 직접 읽어(렌더링 없음)
 * `team-colors.ts`의 `TEAM_COLORS` 값과 같은지 보는 이음새 테스트(`render3d/asset-files.test.ts`와
 * 같은 방식). Node 타입이 필요해 `tsconfig.node.json`이 검사한다.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TEAM_COLORS } from "./team-colors.ts";

const CSS = readFileSync(
  fileURLToPath(new URL("./overlay.module.css", import.meta.url)),
  "utf8",
);

describe("overlay.module.css의 .team<z> 테두리색", () => {
  it.each(TEAM_COLORS.map((color, zone) => [zone, color.accent] as const))(
    ".team%i의 border-left-color가 %s",
    (zone, accent) => {
      const match = new RegExp(
        `\\.team${zone}\\s*{[^}]*border-left-color:\\s*${accent};`,
      ).exec(CSS);
      expect(match, `.team${zone} 규칙`).not.toBeNull();
    },
  );
});
