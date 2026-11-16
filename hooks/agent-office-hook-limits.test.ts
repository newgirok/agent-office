import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HOOK_PATH = fileURLToPath(
  new URL("./agent-office-hook.mjs", import.meta.url),
);

// S8 — hook 머리말은 "1.5초 안에 반드시 끝난다"고 약속한다. 그 약속을 지키는 건
// WATCHDOG_MS·REQUEST_TIMEOUT_MS 상수 값이지, 시간을 재는 테스트가 아니다.
// agent-office-hook.test.ts의 시간 테스트(MAX_ELAPSED_MS)는 동시 검사 부하 때문에
// 여유를 넉넉히 두므로, 워치독이 1500에서 2000~2700ms로 슬쩍 커져도 통과해 버린다.
// 이 테스트는 부하와 무관하게 소스 원문의 상수 선언을 직접 확인해 그 빈틈을 잡는다.
// 값을 바꾸려면 이 테스트도 같이 바꿔야 한다.
describe("agent-office-hook.mjs 시간 상수 (원문 확인)", () => {
  const source = readFileSync(HOOK_PATH, "utf8");

  it("WATCHDOG_MS는 1500으로 선언돼 있다", () => {
    expect(source).toMatch(/\bconst WATCHDOG_MS = 1500;/);
  });

  it("REQUEST_TIMEOUT_MS는 700으로 선언돼 있다", () => {
    expect(source).toMatch(/\bconst REQUEST_TIMEOUT_MS = 700;/);
  });
});
