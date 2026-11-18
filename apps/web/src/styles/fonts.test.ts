/**
 * 글꼴 — 8단계 설계 §5. Node `fs`로 `fonts.css`와 화면 `*.module.css`를 직접 읽어
 * (`lib/render/overlay-css.test.ts`와 같은 방식) `@font-face`가 저장소 안 상대 경로만
 * 가리키는지, 모든 화면 CSS의 `font-family`가 `OVERLAY_FONT_FAMILY`(IBM Plex Sans KR로
 * 시작, 시스템 글꼴 대체가 뒤)와 같은지 본다. Node 타입이 필요해 `tsconfig.node.json`이
 * 검사한다.
 */

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { OVERLAY_FONT_FAMILY } from "../lib/render/overlay-font.ts";

const SRC_ROOT = fileURLToPath(new URL("../", import.meta.url)).replace(
  /\/$/,
  "",
);
const FONTS_CSS = readFileSync(
  fileURLToPath(new URL("./fonts.css", import.meta.url)),
  "utf8",
);

/** Prettier가 긴 값을 여러 줄로 접어도(printWidth) 같은 값으로 보게. */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function fontFaceBlocks(css: string): string[] {
  return [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => m[1] ?? "");
}

describe("OVERLAY_FONT_FAMILY", () => {
  it('"IBM Plex Sans KR"로 시작한다', () => {
    expect(OVERLAY_FONT_FAMILY.startsWith('"IBM Plex Sans KR"')).toBe(true);
  });

  it("시스템 글꼴 대체(sans-serif)가 끝에 있다", () => {
    expect(OVERLAY_FONT_FAMILY.endsWith("sans-serif")).toBe(true);
  });
});

describe("fonts.css의 @font-face", () => {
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

describe("fonts.css의 body", () => {
  it("font-family가 OVERLAY_FONT_FAMILY와 같다(모듈 CSS가 정하지 않은 글 — 브라우저 화면 h1)", () => {
    const body = /^body\s*{([^}]*)}/m.exec(FONTS_CSS)?.[1] ?? "";
    const value = /font-family:\s*([^;]+);/.exec(body)?.[1] ?? "";
    expect(oneLine(value)).toBe(OVERLAY_FONT_FAMILY);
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

/** 앱 모드 제목 띠는 창 테두리라 Windows 제목 표시줄 지침대로 Segoe UI Variable을 쓴다
 * (최종 리뷰 Ruling 5) — 그 글꼴은 `app-title-bar-css.test.ts`가 본다. */
const TITLE_BAR_CSS = "/features/office/app-title-bar.module.css";

describe("화면 전체 *.module.css의 font-family(제목 띠 빼고)", () => {
  const files = listModuleCss(SRC_ROOT);

  it("뺄 제목 띠 CSS가 실제로 있다(빼기가 헛돌지 않게)", () => {
    expect(files.some((file) => file.endsWith(TITLE_BAR_CSS))).toBe(true);
  });

  const declarations = files
    .filter((file) => !file.endsWith(TITLE_BAR_CSS))
    .flatMap((file) => {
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
