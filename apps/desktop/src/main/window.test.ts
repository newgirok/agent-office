import { describe, expect, it } from "vitest";
import { TITLE_BAR_OVERLAY } from "./window.ts";

describe("TITLE_BAR_OVERLAY", () => {
  it("벽 몰딩·벽지 색(팔레트 X·C)과 28px 높이 — createOfficeWindow가 그대로 titleBarOverlay에 쓴다", () => {
    expect(TITLE_BAR_OVERLAY).toEqual({
      color: "#3a3745",
      symbolColor: "#f1e4c8",
      height: 28,
    });
  });
});
