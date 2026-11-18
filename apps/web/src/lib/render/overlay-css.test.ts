/**
 * 이름표 왼쪽 띠 색 — Node `fs`로 `overlay.module.css` 글을 직접 읽어(렌더링 없음)
 * `team-colors.ts`의 `TEAM_COLORS` 값과 같은지 보는 이음새 테스트(`render3d/asset-files.test.ts`와
 * 같은 방식). Node 타입이 필요해 `tsconfig.node.json`이 검사한다.
 *
 * 8단계 설계 §5 — 글꼴(`OVERLAY_FONT_FAMILY`)·`styles/fonts.css`의 `@font-face`·화면
 * `*.module.css` 전체의 `font-family`도 같은 방식(Node `fs`)으로 여기서 묶어 본다
 * (allowDefaultProject 파일 수 상한 때문에 새 Node 테스트 파일을 늘리지 않는다).
 */

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STATUSES } from "@agent-office/shared/screen";
import { BUBBLE_LINE_HEIGHT_PX, BUBBLE_PADDING_Y_PX } from "./bubble-layout.ts";
import { OVERLAY_FONT_FAMILY } from "./overlay-font.ts";
import {
  LABEL_BORDER_LEFT_PX,
  LABEL_LINE_HEIGHT_PX,
  LABEL_PADDING_X_PX,
  labelIsBold,
} from "./overlay-label-fit.ts";
import { ROLE_ICON_BIG_CSS_PIXEL } from "./overlay-icon.ts";
import { ROLE_ICON_ART } from "./role-icon-art.ts";
import { statusBorderPx, TAG_BORDER_PX } from "./status-border.ts";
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

/** 선택자가 줄 맨 앞(".bubble.waiting"·".tail.waiting"이 아니라 ".waiting" 그 자체)인 규칙만. */
function findRule(selector: string): string | null {
  const match = new RegExp(`(?:^|\\n)\\.${selector}\\s*{([^}]*)}`).exec(CSS);
  return match === null ? null : (match[1] ?? "");
}

function ruleBody(selector: string): string {
  const body = findRule(selector);
  if (body === null) throw new Error(`.${selector} 규칙 없음`);
  return body;
}

/** Prettier가 긴 font-family 값을 여러 줄로 접어도(printWidth) 같은 값으로 보게. */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

describe("overlay.module.css의 상태(.waiting·.failed·.done) 테두리", () => {
  it.each(["waiting", "failed", "done"] as const)(
    ".%s(이름표·말풍선 공통)이 border-left를 정하지 않는다 — 이름표 팀 띠가 안 덮인다",
    (status) => {
      const body = ruleBody(status);
      expect(body).not.toMatch(/\bborder\s*:/); // 숏핸드는 네 변을 같이 정한다
      expect(body).not.toMatch(/border-left/);
    },
  );

  it.each([
    ["waiting", "#2b1d1a"],
    ["failed", "#2b1d1a"],
    ["done", "#4e7447"],
  ] as const)(
    ".bubble.%s가 왼쪽 테두리를 %s로 온전히 되돌린다(말풍선엔 팀 띠가 없다)",
    (status, color) => {
      const body = ruleBody(`bubble\\.${status}`);
      expect(body).toMatch(new RegExp(`border-left:\\s*2px solid ${color};`));
    },
  );
});

describe("overlay.module.css의 글꼴·막힘 말풍선 칠(Task 13)", () => {
  it(".tag 글꼴이 OVERLAY_FONT_FAMILY와 같다(텍스처·폭 재기와 한 값)", () => {
    expect(oneLine(ruleBody("tag"))).toContain(
      `font-family: ${OVERLAY_FONT_FAMILY};`,
    );
  });

  it(".bubble.failed·.tail.failed는 빨간 칠·크림 글·진갈 테두리", () => {
    // 복합 선택자라 ruleBody(줄 맨 앞 단독 선택자)로는 못 찾는다.
    const match = /(?:^|\n)\.bubble\.failed,\s*\.tail\.failed\s*{([^}]*)}/.exec(
      CSS,
    );
    expect(match, ".bubble.failed, .tail.failed 규칙").not.toBeNull();
    const body = match?.[1] ?? "";
    expect(body).toMatch(/background:\s*#c2413a;/);
    expect(body).toMatch(/(?:^|[\s;])color:\s*#fbf6ea;/);
    expect(body).toMatch(/border-color:\s*#2b1d1a;/);
  });

  it(".bubble.failed는 굵게, 이름표 .failed는 칠하지 않는다(테두리만)", () => {
    expect(ruleBody("bubble\\.failed")).toMatch(/font-weight:\s*bold;/);
    expect(ruleBody("failed")).not.toMatch(/background/);
  });
});

describe("overlay.module.css와 크기 재기 상수(이름표 글 칸·말풍선 높이)", () => {
  it(".tag 테두리 1px = TAG_BORDER_PX", () => {
    expect(ruleBody("tag")).toMatch(
      new RegExp(`border:\\s*${TAG_BORDER_PX}px solid`),
    );
  });

  it(".label 패딩 0 4px·왼쪽 띠 3px = LABEL_PADDING_X_PX·LABEL_BORDER_LEFT_PX", () => {
    const body = ruleBody("label");
    expect(body).toMatch(new RegExp(`padding:\\s*0 ${LABEL_PADDING_X_PX}px;`));
    expect(body).toMatch(
      new RegExp(`border-left-width:\\s*${LABEL_BORDER_LEFT_PX}px;`),
    );
  });

  it.each([...STATUSES])(
    "%s — 상태 규칙의 위·오른쪽·아래 테두리 폭 = statusBorderPx(규칙이 없으면 .tag 기본)",
    (status) => {
      const body = findRule(status);
      if (body === null) {
        expect(statusBorderPx(status)).toBe(TAG_BORDER_PX);
        return;
      }
      for (const side of ["top", "right", "bottom"]) {
        expect(body).toMatch(
          new RegExp(`border-${side}:\\s*${statusBorderPx(status)}px solid`),
        );
      }
    },
  );

  it.each([...STATUSES])(
    "%s — 상태 규칙의 굵기 = labelIsBold(이름표 폭을 굵은 글꼴로 잴지)",
    (status) => {
      const bold = /font-weight:\s*bold;/.test(findRule(status) ?? "");
      expect(labelIsBold(status)).toBe(bold);
    },
  );

  it(".bubble 줄 높이 16px·위아래 패딩 2px = BUBBLE_LINE_HEIGHT_PX·BUBBLE_PADDING_Y_PX", () => {
    const body = ruleBody("bubble");
    expect(body).toMatch(
      new RegExp(`line-height:\\s*${BUBBLE_LINE_HEIGHT_PX}px;`),
    );
    expect(body).toMatch(new RegExp(`padding:\\s*${BUBBLE_PADDING_Y_PX}px `));
  });

  it(".label 줄 높이 14px·위아래 패딩 0 = LABEL_LINE_HEIGHT_PX(말풍선이 피할 이름표 상자 높이, Ruling 7)", () => {
    const body = ruleBody("label");
    expect(body).toMatch(
      new RegExp(`line-height:\\s*${LABEL_LINE_HEIGHT_PX}px;`),
    );
    expect(body).toMatch(/padding:\s*0 /);
  });

  it(".roleBig > svg 너비·높이 = 역할 아이콘 칸(7) × ROLE_ICON_BIG_CSS_PIXEL(설계 §4)", () => {
    const grid = Math.max(
      0,
      ...Object.values(ROLE_ICON_ART).map((art) => art.rows.length),
    );
    const big = grid * ROLE_ICON_BIG_CSS_PIXEL;
    const body = ruleBody("roleBig > svg");
    expect(body).toMatch(new RegExp(`width:\\s*${big}px;`));
    expect(body).toMatch(new RegExp(`height:\\s*${big}px;`));
  });
});

describe("OVERLAY_FONT_FAMILY(8단계 설계 §5)", () => {
  it('"IBM Plex Sans KR"로 시작한다', () => {
    expect(OVERLAY_FONT_FAMILY.startsWith('"IBM Plex Sans KR"')).toBe(true);
  });

  it("시스템 글꼴 대체(sans-serif)가 끝에 있다", () => {
    expect(OVERLAY_FONT_FAMILY.endsWith("sans-serif")).toBe(true);
  });
});

const FONTS_CSS = readFileSync(
  fileURLToPath(new URL("../../styles/fonts.css", import.meta.url)),
  "utf8",
);

function fontFaceBlocks(css: string): string[] {
  return [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => m[1] ?? "");
}

describe("styles/fonts.css의 @font-face", () => {
  const blocks = fontFaceBlocks(FONTS_CSS);

  it("Regular 400·SemiBold 600 두 블록", () => {
    expect(blocks).toHaveLength(2);
    const weights = blocks.map((b) => /font-weight:\s*(\d+);/.exec(b)?.[1]);
    expect(weights.sort()).toEqual(["400", "600"]);
  });

  it.each(blocks)(
    "family가 IBM Plex Sans KR, src는 저장소 안 상대 경로뿐(http·// 없음), swap",
    (body) => {
      expect(body).toMatch(/font-family:\s*"IBM Plex Sans KR";/);
      expect(body).toMatch(/font-display:\s*swap;/);
      const src = /src:\s*url\(("[^"]*"|[^)]*)\)/.exec(body)?.[1] ?? "";
      expect(src).not.toMatch(/^"?(https?:)?\/\//);
      expect(src.replace(/"/g, "")).toMatch(
        /^\.\.\/assets\/fonts\/ibm-plex-sans-kr-(regular|semibold)\.woff2$/,
      );
    },
  );

  it("woff2 두 파일을 하나씩 가리킨다(Regular·SemiBold)", () => {
    const srcs = blocks.map((b) =>
      /src:\s*url\(("[^"]*"|[^)]*)\)/.exec(b)?.[1]?.replace(/"/g, ""),
    );
    expect(new Set(srcs).size).toBe(2);
  });
});

/** 화면이 그리는 CSS 모듈만 — src 전체를 재귀로 찾는다. */
function listModuleCss(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return listModuleCss(path);
    return entry.name.endsWith(".module.css") ? [path] : [];
  });
}

describe("화면 전체 *.module.css의 font-family", () => {
  const srcRoot = fileURLToPath(new URL("../../", import.meta.url)).replace(
    /\/$/,
    "",
  );
  const declarations = listModuleCss(srcRoot).flatMap((file) => {
    const css = readFileSync(file, "utf8");
    return [...css.matchAll(/font-family:\s*([^;]+);/g)].map((m) => ({
      file,
      value: oneLine(m[1] ?? ""),
    }));
  });

  it("적어도 하나는 찾는다(이 테스트가 빈 통과가 아님을 보장)", () => {
    expect(declarations.length).toBeGreaterThan(0);
  });

  it.each(declarations.map((d) => [d.file, d.value] as const))(
    "%s의 font-family가 OVERLAY_FONT_FAMILY와 같다",
    (_file, value) => {
      expect(value).toBe(OVERLAY_FONT_FAMILY);
    },
  );
});
