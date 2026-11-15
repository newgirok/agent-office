/**
 * 이음새 테스트 — desktop이 정한 기본 창 크기를 web의 실제 배율 판정(`fitDeviceScale`)에
 * 넣어 2배가 나오는지 본다. web 코드는 **테스트 파일에서만** import한다(main 번들에는 들어가지
 * 않는다 — `index.ts`에서 닿지 않음). 창은 테두리가 없고, 앱 모드 화면은 위 32px 제목
 * 표시줄 띠 아래 남는 영역 전체를 사무실 영역으로 쓴다 — 그 영역의 `clientWidth`·
 * `clientHeight`는 창 CSS 크기에서 띠 높이만 뺀 값이다.
 */

import { describe, expect, it } from "vitest";
import { fitDeviceScale } from "../../../web/src/lib/render/scale.ts";
import { TITLE_BAR_HEIGHT, restoreBounds } from "./window-state.ts";

const WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 };

describe("기본 창 크기 × 화면 배율 판정", () => {
  for (const scaleFactor of [1, 1.25, 1.5, 1.75, 2]) {
    it(`배율 ${scaleFactor}에서 기본 창의 사무실 영역(띠 아래)은 기기 픽셀 2배로 그려진다`, () => {
      const bounds = restoreBounds(null, [WORK_AREA], {
        workArea: WORK_AREA,
        scaleFactor,
      });
      expect(
        fitDeviceScale(
          bounds.width,
          bounds.height - TITLE_BAR_HEIGHT,
          scaleFactor,
        ).scale,
      ).toBe(2);
    });
  }
});
