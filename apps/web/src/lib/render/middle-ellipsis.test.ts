import { describe, expect, it } from "vitest";
import { ELLIPSIS, middleEllipsis } from "./middle-ellipsis.ts";

/** 재기 = 코드 포인트 수(서로게이트 쌍 하나 = 1). */
const count = (s: string): number => Array.from(s).length;

describe("middleEllipsis — 앞 ⌈n/2⌉ + … + 뒤 ⌊n/2⌋", () => {
  it("긴 이름은 가운데를 줄인다", () => {
    expect(middleEllipsis("agent-office-feature-branch", 15, count)).toBe(
      "agent-o…-branch",
    );
  });

  it("맞으면 그대로", () => {
    expect(middleEllipsis("agent-office", 15, count)).toBe("agent-office");
  });

  it("최대 3~21마다 결과가 최대 안이고, … 앞은 원문 앞·뒤는 원문 끝", () => {
    const text = "agent-office-feature-branch";
    for (let max = 3; max <= 21; max += 1) {
      const out = middleEllipsis(text, max, count);
      expect(count(out), `max ${max}`).toBeLessThanOrEqual(max);
      const [head = "", tail = ""] = out.split(ELLIPSIS);
      expect(out).toContain(ELLIPSIS);
      expect(text.startsWith(head), `max ${max}`).toBe(true);
      expect(text.endsWith(tail), `max ${max}`).toBe(true);
    }
  });

  it("한 글자도 못 남기면 …만", () => {
    expect(middleEllipsis("agent-office", 1, count)).toBe(ELLIPSIS);
  });

  it("최대 0·NaN이면 빈 글", () => {
    expect(middleEllipsis("agent-office", 0, count)).toBe("");
    expect(middleEllipsis("agent-office", Number.NaN, count)).toBe("");
  });

  it("한글", () => {
    expect(middleEllipsis("에이전트사무실폴더", 5, count)).toBe("에이…폴더");
  });

  it("서로게이트 쌍을 자르지 않는다", () => {
    expect(middleEllipsis("a😀b😀c", 4, count)).toBe("a😀…c");
  });
});
