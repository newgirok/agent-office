/**
 * 카펫 바닥(8단계 설계 §2·§3) — 방 안은 그레이지 카펫 타일, 방 밖은 같은 건물 층의 더 어둡고
 * 회색에 가까운 카펫이 창 가장자리 너머까지 이어진다(빈 배경색이 보이지 않게). 무늬는 이미지
 * 파일·URL 없이 캔버스에 그린다 — 캔버스가 없으면(테스트·Node) 무늬 없이 바탕색만.
 * 건물 바닥은 빛·그림자 받기 없이 한 판(그리기 호출 1, 투명 없음).
 */

import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import { ROOM } from "../render/view-fit.ts";

/** 방 안 카펫 — 그레이지(설계 팔레트). */
export const ROOM_CARPET = "#9b9388";
/** 건물 바닥 카펫 — 방 안보다 어둡고 채도가 낮은 같은 계열. */
export const BUILDING_CARPET = "#5d5b56";

/** 카펫 무늬 한 장이 덮는 월드 크기 — 한 장에 카펫 타일 4×4라 타일 하나가 2월드. */
const CARPET_SPAN = 8;
const CANVAS_SIZE = 512;
const TILES = 4;

/** 건물 바닥 한 변(월드) — 1920×420·3840×600 같은 넓은 창의 화면 모서리까지(`room.test.ts`). */
const BUILDING_FLOOR_SIZE = 200;
/** 방 바닥 윗면(y 0)보다 조금 아래 — 방 안에서는 방 바닥에 가려진다. */
const BUILDING_FLOOR_Y = -0.01;

/** 캔버스를 만든다 — 없으면 null(무늬 없이 바탕색). */
export type MakeCanvas = () => HTMLCanvasElement | null;

/** 쿼터 턴(타일마다 결 방향을 90° 돌려 까는) 카펫 타일 — 밝기를 조금씩 흔들고 점 무늬·이음매. */
function drawCarpet(g: CanvasRenderingContext2D, base: string): void {
  const { h, s, l } = new Color(base).getHSL(
    { h: 0, s: 0, l: 0 },
    SRGBColorSpace,
  );
  const hue = Math.round(h * 360);
  const sat = Math.round(s * 100);
  const light = l * 100;
  const tone = (dl: number, alpha = 1): string =>
    `hsla(${hue}, ${sat}%, ${(light + dl).toFixed(1)}%, ${alpha})`;
  const size = CANVAS_SIZE / TILES;
  for (let r = 0; r < TILES; r++) {
    for (let c = 0; c < TILES; c++) {
      const dl = (((r * 7 + c * 13) % 5) - 2) * 0.7;
      const x0 = c * size;
      const y0 = r * size;
      g.fillStyle = tone(dl);
      g.fillRect(x0, y0, size, size);
      g.fillStyle = tone(dl - 5, 0.35);
      const across = (r + c) % 2 === 0;
      for (let k = 3; k < size; k += 6) {
        if (across) g.fillRect(x0, y0 + k, size, 1);
        else g.fillRect(x0 + k, y0, 1, size);
      }
      g.fillStyle = tone(dl - 12, 0.45);
      for (let k = 0; k < 40; k++) {
        const x = (k * 37 + r * 91 + c * 53) % size;
        const y = (k * 59 + r * 17 + c * 71) % size;
        g.fillRect(x0 + x, y0 + y, 2, 2);
      }
    }
  }
  g.fillStyle = tone(-14, 0.35);
  for (let i = 0; i <= TILES; i++) {
    g.fillRect(i * size - 1, 0, 2, CANVAS_SIZE);
    g.fillRect(0, i * size - 1, CANVAS_SIZE, 2);
  }
}

/** 카펫 무늬 텍스처 — `spanX`·`spanZ`는 덮을 월드 크기. 캔버스가 없으면 null(바탕색만 쓴다). */
export function carpetTexture(
  base: string,
  spanX: number,
  spanZ: number,
  makeCanvas: MakeCanvas,
): CanvasTexture | null {
  const canvas = makeCanvas();
  const g = canvas?.getContext("2d") ?? null;
  if (canvas === null || g === null) return null;
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  drawCarpet(g, base);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.set(spanX / CARPET_SPAN, spanZ / CARPET_SPAN);
  return map;
}

/**
 * 방 밖 건물 바닥 — 방 가운데에 깐 큰 판 하나. 빛을 받지 않는 재질에 보이는 색을 그대로
 * 굽는다(톤 매핑도 안 함): 조명이 고른 평평한 판이라 빛 계산이 보이는 차이를 만들지 않고,
 * 화면 절반을 덮는 판의 픽셀마다 빛 계산을 줄인다(8단계 설계 §6).
 */
export function buildBuildingFloor(makeCanvas: MakeCanvas): Mesh {
  const size = BUILDING_FLOOR_SIZE;
  const map = carpetTexture(BUILDING_CARPET, size, size, makeCanvas);
  const floor = new Mesh(
    new PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      ...(map === null ? { color: BUILDING_CARPET } : { map }),
      toneMapped: false,
    }),
  );
  floor.name = "building-floor";
  floor.position.set(ROOM.width / 2, BUILDING_FLOOR_Y, ROOM.depth / 2);
  return floor;
}
