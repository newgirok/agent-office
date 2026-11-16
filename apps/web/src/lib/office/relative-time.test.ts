import { expect, it } from "vitest";
import { relativeTime } from "./relative-time.ts";

it("60초 미만이면 방금", () => {
  expect(relativeTime(0, 59_000)).toBe("방금");
});

it("60초면 1분 전", () => {
  expect(relativeTime(0, 60_000)).toBe("1분 전");
});

it("59분 59초는 59분 전", () => {
  expect(relativeTime(0, 3_599_000)).toBe("59분 전");
});

it("60분이면 1시간 전", () => {
  expect(relativeTime(0, 3_600_000)).toBe("1시간 전");
});

it("미래 시각(at > now)이면 방금", () => {
  expect(relativeTime(10_000, 0)).toBe("방금");
});
