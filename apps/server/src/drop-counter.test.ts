import { describe, expect, it } from "vitest";
import { createDropCounter, formatDropLine } from "./drop-counter.ts";

describe("createDropCounter", () => {
  it("count 뒤 take()는 이유별 횟수를 돌려주고 비운다", () => {
    const drops = createDropCounter();
    drops.count("schema");
    drops.count("schema");
    drops.count("schema");
    drops.count("body-limit");

    expect(formatDropLine(drops.take())).toBe(
      "버린 이벤트(지난 1분): schema 3, body-limit 1",
    );
    expect(formatDropLine(drops.take())).toBeNull();
  });
});

describe("formatDropLine", () => {
  it("비어 있으면 null", () => {
    expect(formatDropLine({})).toBeNull();
  });

  it("0인 이유는 뺀다", () => {
    expect(formatDropLine({ schema: 0, "body-limit": 2 })).toBe(
      "버린 이벤트(지난 1분): body-limit 2",
    );
  });

  it("처음 count()한 순서대로 늘어놓는다", () => {
    const drops = createDropCounter();
    drops.count("token");
    drops.count("origin");
    expect(formatDropLine(drops.take())).toBe(
      "버린 이벤트(지난 1분): token 1, origin 1",
    );
  });
});
