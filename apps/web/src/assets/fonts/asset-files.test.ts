/**
 * 글꼴 에셋 폴더 검사 — Node `fs`로 `src/assets/fonts/`를 직접 읽는다
 * (`render3d/asset-files.test.ts`와 같은 방식). 출처·라이선스는
 * `docs/operations/asset-provenance.md`. Node 타입이 필요해 `tsconfig.node.json`이 검사한다.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("./", import.meta.url));

/** 설계 §5 — 서브셋 WOFF2 둘 + OFL 전문 합계 상한. */
const FONT_BUDGET_BYTES = 1.5 * 1024 * 1024;

const WOFF2_FILES = [
  "ibm-plex-sans-kr-regular.woff2",
  "ibm-plex-sans-kr-semibold.woff2",
];

describe("fonts 에셋 파일", () => {
  it("Regular·SemiBold WOFF2가 있다", () => {
    const names = readdirSync(ROOT);
    for (const name of WOFF2_FILES) expect(names).toContain(name);
  });

  it("OFL.txt(SIL Open Font License)가 있다", () => {
    const names = readdirSync(ROOT);
    expect(names).toContain("OFL.txt");
    const text = readFileSync(`${ROOT}OFL.txt`, "utf8");
    expect(text).toContain("SIL OPEN FONT LICENSE");
    expect(text).toContain("Version 1.1");
  });

  it("폴더 합계가 예산(1.5 MB) 이하", () => {
    const files = readdirSync(ROOT).filter((name) => !name.endsWith(".ts"));
    const total = files.reduce(
      (sum, name) => sum + statSync(`${ROOT}${name}`).size,
      0,
    );
    expect(total).toBeLessThanOrEqual(FONT_BUDGET_BYTES);
  });

  it("WOFF2 파일은 빈 파일이 아니고 WOFF2 매직 번호로 시작한다", () => {
    for (const name of WOFF2_FILES) {
      const bytes = readFileSync(`${ROOT}${name}`);
      expect(bytes.length).toBeGreaterThan(0);
      expect(bytes.toString("latin1", 0, 4)).toBe("wOF2");
    }
  });

  it("폴더엔 두 WOFF2·OFL.txt·이 테스트 파일만 있다(다른 포맷 섞이지 않음)", () => {
    const names = readdirSync(ROOT).sort();
    expect(names).toEqual(
      [...WOFF2_FILES, "OFL.txt", "asset-files.test.ts"].sort(),
    );
  });
});
