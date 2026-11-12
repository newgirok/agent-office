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
      "버린 이벤트(지난 1분): body-limit 1, schema 3",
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

  it("DropReason 선언 순서(origin·host·content-type·token·body-limit·json·schema)대로 늘어놓는다", () => {
    const drops = createDropCounter();
    drops.count("token");
    drops.count("origin");
    expect(formatDropLine(drops.take())).toBe(
      "버린 이벤트(지난 1분): origin 1, token 1",
    );
  });
});
