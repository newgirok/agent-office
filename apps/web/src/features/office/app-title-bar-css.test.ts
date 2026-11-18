/**
 * 제목 띠 글꼴 — Node `fs`로 `app-title-bar.module.css` 글을 직접 읽어(렌더링 없음)
 * 제목·칩 글꼴이 Windows 제목 표시줄 지침의 시스템 글꼴(Segoe UI Variable)인지 본다 —
 * 창 테두리는 OS 영역이라 8단계 글꼴(IBM Plex Sans KR)을 쓰지 않는다(최종 리뷰 Ruling 5).
 * `lib/render/overlay-css.test.ts`와 같은 방식. Node 타입이 필요해 `tsconfig.node.json`이
 * 검사한다.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

/** 제목 띠 글꼴 — 7단계까지와 같은 값. `styles/fonts.test.ts`는 이 파일만 Plex 검사에서 뺀다. */
const TITLE_BAR_FONT_FAMILY =
  '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';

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
  ".%s 글꼴이 Segoe UI Variable(Windows 제목 표시줄 지침)이고 IBM Plex Sans KR이 아니다",
  (selector) => {
    const body = ruleBody(selector);
    // Prettier가 긴 font-family 값을 여러 줄로 접어도(printWidth) 같은 값으로 보게.
    expect(body.replace(/\s+/g, " ")).toContain(
      `font-family: ${TITLE_BAR_FONT_FAMILY};`,
    );
    expect(body).not.toContain("IBM Plex Sans KR");
    expect(body).not.toMatch(/(?:^|[\s;])font:/); // 숏핸드가 글꼴을 따로 정하지 않게
  },
);

/** `.summary`가 컨테이너 쿼리 기준(Task B5) — 칩 영역 실제 폭으로 긴 글/짧은 글/기다림만 가른다. */
it(".summary가 컨테이너 쿼리 기준(container-type: inline-size)", () => {
  const body = ruleBody("summary");
  expect(body).toContain("container-type: inline-size;");
  expect(body).toMatch(/container-name:\s*(\S+);/);
});

/** `@container <name> (max-width: Npx) { ... }` 블록의 본문 — 중첩 `{}`를 세어 짝 맞는
 * 닫는 중괄호까지 자른다(정규식만으로는 안쪽 규칙의 `}`에서 먼저 끊긴다). */
function containerQueries(): { maxWidth: number; body: string }[] {
  const name = /container-name:\s*(\S+);/.exec(ruleBody("summary"))?.[1];
  if (name === undefined) throw new Error("container-name 없음");
  const head = new RegExp(
    `@container\\s+${name}\\s*\\(max-width:\\s*(\\d+)px\\)\\s*{`,
    "g",
  );
  const out: { maxWidth: number; body: string }[] = [];
  for (const match of CSS.matchAll(head)) {
    const start = (match.index ?? 0) + match[0].length;
    let depth = 1;
    let end = start;
    while (depth > 0 && end < CSS.length) {
      if (CSS[end] === "{") depth += 1;
      else if (CSS[end] === "}") depth -= 1;
      end += 1;
    }
    out.push({
      maxWidth: Number(match[1]),
      body: CSS.slice(start, end - 1),
    });
  }
  return out;
}

it("컨테이너 쿼리 문턱이 두 단계(긴 글 → 짧은 글, 짧은 글 → 기다림만)이고 좁은 쪽이 더 작은 폭", () => {
  const queries = containerQueries();
  expect(queries).toHaveLength(2);
  const widths = queries.map((q) => q.maxWidth).sort((a, b) => a - b);
  expect(widths[0]).toBeLessThan(widths[1] ?? 0);
});

/** 8단계 마무리 점검 — 데스크톱 최소 창(480)의 칩 영역은 약 191~200px, 긴 글 셋은 두 자리
 * 수까지 약 224px(IBM Plex Sans KR일 때 playwright 실측, Segoe UI Variable은 이보다 좁다).
 * 넓은 문턱이 그보다 작으면 480에서 긴 글이 남아 마지막 칩이 잘린다. */
it("넓은 문턱이 긴 글 셋(두 자리 수 약 224px)보다 커서 480 창은 짧은 글 단계", () => {
  const widest = Math.max(...containerQueries().map((q) => q.maxWidth));
  expect(widest).toBeGreaterThanOrEqual(224);
});

it("어느 컨테이너 쿼리 단계에서도 .chipWaiting은 숨기지 않는다(기다림은 늘 보인다)", () => {
  for (const { body } of containerQueries()) {
    expect(body).not.toMatch(/\.chipWaiting\b/);
  }
});

it("짧은 글 단계(더 넓은 문턱)에서 .long을 눈에만 숨기고(화면 읽기 도구는 읽음) .short을 보인다", () => {
  const queries = containerQueries();
  const widest = queries.reduce((a, b) => (a.maxWidth > b.maxWidth ? a : b));
  const long = /\.long\s*{([^}]*)}/.exec(widest.body)?.[1] ?? "";
  expect(long).not.toMatch(/display:\s*none;/); // display: none이면 읽지도 않는다
  expect(long).toContain("position: absolute;");
  expect(long).toContain("clip-path: inset(50%);");
  expect(widest.body).toMatch(/\.short\s*{[^}]*display:\s*inline;/);
});

/** Fix round 1(리뷰 Important) — 가장 좁은 문턱(기다림만)에서 실제로 기다림이 아닌
 * 칩 셋이 숨는지. "chipWaiting은 어느 단계에서도 안 숨는다" 테스트는 반대 방향만
 * 확인해, narrower query 본문에 숨김 규칙이 실제로 있는지는 비어 있었다. */
it("가장 좁은 문턱(기다림만)에서 .chipFailed·.chipHidden·.chipHiddenWaiting이 숨는다", () => {
  const queries = containerQueries();
  const narrowest = queries.reduce((a, b) => (a.maxWidth < b.maxWidth ? a : b));
  for (const name of ["chipFailed", "chipHidden", "chipHiddenWaiting"]) {
    expect(narrowest.body).toMatch(new RegExp(`\\.${name}\\b`));
  }
  expect(narrowest.body).toMatch(/display:\s*none;/);
});
