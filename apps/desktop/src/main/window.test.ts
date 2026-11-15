import { describe, expect, it } from "vitest";
import { OFFICE_WINDOW_FRAME, TITLE_BAR_OVERLAY } from "./window.ts";

describe("TITLE_BAR_OVERLAY", () => {
  it("벽 몰딩·벽지 색(팔레트 X·C)과 Windows 표준 제목 표시줄 높이 32px", () => {
    expect(TITLE_BAR_OVERLAY).toEqual({
      color: "#3a3745",
      symbolColor: "#f1e4c8",
      height: 32,
    });
  });
});

describe("OFFICE_WINDOW_FRAME", () => {
  it("테두리 없는 창 + 창 버튼 오버레이, 최대화 켬·전체 화면 끔", () => {
    expect(OFFICE_WINDOW_FRAME).toEqual({
      titleBarStyle: "hidden",
      titleBarOverlay: TITLE_BAR_OVERLAY,
      maximizable: true,
      fullscreenable: false,
    });
  });
});
