/**
 * 이름표 대체 글 맞춤(Task B4 — impeccable 점검) — 역할 표 밖 이름의 대체 글(앞 6글자 +
 * `…`)이 넓은 글자(한글 등)라 44 칸에도 안 들어갈 때, 가운데 줄임으로 `…`가 둘 생기지
 * 않고 "들어가는 만큼 앞 글자 + `…`"로 줄어야 한다(설계 §3.2). 리드 `리드 N`은 그대로.
 */

import { describe, expect, it } from "vitest";
import { createLabelFitter } from "./overlay-label-fit.ts";

/** 한글은 12px, 그 밖(`…` 포함)은 6px로 어림잡는 가짜 측정기. */
const hangulWide = (text: string): number =>
  Array.from(text).reduce((sum, ch) => sum + (/[가-힣]/u.test(ch) ? 12 : 6), 0);

describe("createLabelFitter — `…`로 끝나는 대체 글은 앞 글자만 줄인다", () => {
  // boxWidthPx 56 - inset(waiting, 13) = 가용 43 → 한글 3글자 + `…`(42)까지 든다.
  it("넓은 글자라 앞 6글자 + `…`도 안 들면 들어가는 만큼 앞 글자 + `…` 하나", () => {
    const fitter = createLabelFitter(hangulWide);
    const result = fitter.fit(
      "a",
      "데이터마이그레이션검사기",
      56,
      "waiting",
      "데이터마이그…",
    );
    expect(result.fellBack).toBe(true);
    expect(result.text).toBe("데이터…");
    expect(result.fallbackText).toBe("데이터…");
  });

  it("한 글자 + `…`도 안 들면 `…`만", () => {
    const fitter = createLabelFitter(hangulWide);
    // 가용 16 — "데…"(18)도 넘는다.
    const result = fitter.fit(
      "a",
      "데이터마이그레이션",
      29,
      "waiting",
      "데이터마이그…",
    );
    expect(result.text).toBe("…");
  });

  it("리드 `리드 N`처럼 `…`로 끝나지 않는 대체 글은 지금처럼 가운데 줄임", () => {
    const fitter = createLabelFitter(hangulWide);
    // 가용 31 — "리드 12"(42)는 넘고 가운데 줄임 "리…2"(24)가 든다.
    const result = fitter.fit("a", "office-3d", 44, "waiting", "리드 12");
    expect(result.fallbackText).toBe("리…2");
  });
});
