/**
 * 이음새 테스트 — desktop이 정한 기본 창 크기(OS 배율 무관, CSS px)의 사무실 영역이 web의
 * 작은 창 판정(`isSmallOffice`, 방 배율 기준)에 걸리지 않는지, 최소 창은 실제로 걸리는지
 * 본다. web 코드는 **테스트 파일에서만** import한다(main 번들에는 들어가지 않는다 —
 * `index.ts`에서 닿지 않음). 창은 테두리가 없고, 앱 모드 화면은 위 32px 제목 표시줄 띠 아래
 * 남는 영역 전체를 사무실 영역으로 쓴다 — 그 영역의 `clientWidth`·`clientHeight`는 창 CSS
 * 크기에서 띠 높이만 뺀 값이다.
 */

import { describe, expect, it } from "vitest";
import { isSmallOffice } from "../../../web/src/lib/render/view-fit.ts";
import {
  MIN_SIZE,
  TITLE_BAR_HEIGHT,
  restoreBounds,
  type SavedWindowState,
} from "./window-state.ts";

const WORK_AREAS = [
  { x: 0, y: 0, width: 1920, height: 1040 }, // 100%
  { x: 0, y: 0, width: 1536, height: 824 }, // 125%
  { x: 0, y: 0, width: 1280, height: 680 }, // 150%
  { x: 0, y: 0, width: 1152, height: 672 }, // 175% 근처
  { x: 0, y: 0, width: 1024, height: 592 }, // 250%
];

describe("기본 창의 사무실 영역은 작은 창 판정에 걸리지 않는다", () => {
  for (const workArea of WORK_AREAS) {
    it(`작업 영역 ${workArea.width}×${workArea.height}`, () => {
      const bounds = restoreBounds(null, [workArea], { workArea });
      expect(
        isSmallOffice(bounds.width, bounds.height - TITLE_BAR_HEIGHT),
      ).toBe(false);
      expect(bounds.height - TITLE_BAR_HEIGHT).toBeGreaterThanOrEqual(288);
    });
  }

  it("legacy 480×320 저장값도 복원 뒤 작은 창 판정에 걸리지 않는다", () => {
    const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
    const saved: SavedWindowState = {
      x: 600,
      y: 300,
      width: 480,
      height: 320,
      alwaysOnTop: false,
      legacy: true,
    };
    const bounds = restoreBounds(saved, [workArea], { workArea });
    expect(isSmallOffice(bounds.width, bounds.height - TITLE_BAR_HEIGHT)).toBe(
      false,
    );
  });

  it("최소 창은 작은 창 판정에 걸린다 — 규칙이 실제로 갈린다", () => {
    expect(
      isSmallOffice(MIN_SIZE.width, MIN_SIZE.height - TITLE_BAR_HEIGHT),
    ).toBe(true);
  });

  it("넓기만 한 창도 방이 작으면 작은 창 — 1920×420 창", () => {
    expect(isSmallOffice(1920, 420 - TITLE_BAR_HEIGHT)).toBe(true);
  });
});
