import { describe, expect, it } from "vitest";
import { trayIconRgba } from "./tray-icons.ts";
import { TRAY_STATES } from "./tray-state.ts";

function pixelAt(
  icon: { width: number; data: Uint8ClampedArray },
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const offset = (y * icon.width + x) * 4;
  const { data } = icon;
  return [
    data[offset] ?? 0,
    data[offset + 1] ?? 0,
    data[offset + 2] ?? 0,
    data[offset + 3] ?? 0,
  ];
}

describe("trayIconRgba", () => {
  it("크기가 요청한 width·height와 같다", () => {
    for (const state of TRAY_STATES) {
      for (const size of [16, 32] as const) {
        const icon = trayIconRgba(state, size);
        expect(icon.width).toBe(size);
        expect(icon.height).toBe(size);
        expect(icon.data.length).toBe(size * size * 4);
      }
    }
  });

  it("상태마다 16px 그림이 서로 다르다", () => {
    const grids = TRAY_STATES.map((state) => trayIconRgba(state, 16).data);
    for (let i = 0; i < grids.length; i += 1) {
      for (let j = i + 1; j < grids.length; j += 1) {
        expect(grids[i]).not.toEqual(grids[j]);
      }
    }
  });

  it("32px은 16px을 2배로 키운 모양(같은 실루엣)", () => {
    for (const state of TRAY_STATES) {
      const small = trayIconRgba(state, 16);
      const large = trayIconRgba(state, 32);
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const smallPixel = pixelAt(small, x, y);
          expect(pixelAt(large, x * 2, y * 2)).toEqual(smallPixel);
          expect(pixelAt(large, x * 2 + 1, y * 2)).toEqual(smallPixel);
          expect(pixelAt(large, x * 2, y * 2 + 1)).toEqual(smallPixel);
          expect(pixelAt(large, x * 2 + 1, y * 2 + 1)).toEqual(smallPixel);
        }
      }
    }
  });

  it("waiting 아이콘에 화면과 같은 노랑(#ffd23f) 픽셀이 있다", () => {
    const icon = trayIconRgba("waiting", 16);
    const hasYellow = () => {
      for (let i = 0; i < icon.data.length; i += 4) {
        if (
          icon.data[i] === 0xff &&
          icon.data[i + 1] === 0xd2 &&
          icon.data[i + 2] === 0x3f &&
          icon.data[i + 3] === 0xff
        ) {
          return true;
        }
      }
      return false;
    };
    expect(hasYellow()).toBe(true);
  });

  it("none·working·error 아이콘에는 노랑 픽셀이 없다", () => {
    for (const state of ["none", "working", "error"] as const) {
      const icon = trayIconRgba(state, 16);
      for (let i = 0; i < icon.data.length; i += 4) {
        const isYellow =
          icon.data[i] === 0xff &&
          icon.data[i + 1] === 0xd2 &&
          icon.data[i + 2] === 0x3f &&
          icon.data[i + 3] === 0xff;
        expect(isYellow).toBe(false);
      }
    }
  });

  it("투명 픽셀은 alpha 0", () => {
    const icon = trayIconRgba("none", 16);
    expect(pixelAt(icon, 0, 0)).toEqual([0, 0, 0, 0]);
  });
});
