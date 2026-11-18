/**
 * 각인 플라스틱 판 하나 — 판 몸(상자) + 앞면 글 텍스처 평면(`CanvasTexture`, 그리기는
 * `sign-face.ts`). 명판·`+N` 카드·`+N팀` 판(`sign-boards.ts`)이 같이 쓴다. 보임을 바꿀 그룹과
 * 지난 면 값을 들고 있어, 면 값이 같으면 다시 그리지 않는다.
 */

import {
  CanvasTexture,
  type Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { plateCanvasSize, type SignContext } from "./sign-face.ts";
import { slab } from "./signs.ts";

export interface SignCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: SignContext;
}

export type MakeSignCanvas = (
  width: number,
  height: number,
) => SignCanvas | null;

export function domSignCanvas(doc: Document): MakeSignCanvas {
  return (width, height) => {
    const canvas = doc.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    return ctx === null ? null : { canvas, ctx };
  };
}

export interface SignPlateOptions {
  readonly makeCanvas: MakeSignCanvas;
  readonly anisotropy: number;
}

/** 판 두께(명판 밑 팀 색 띠도 같은 두께). */
export const PLATE_DEPTH = 0.03;
/** 앞면 글 평면을 판 앞면에서 띄우는 틈 — 같은 면에 겹쳐 깜빡이지 않게. */
const FACE_GAP = 0.002;

/** 각인 플라스틱 — 무광보다 조금 매끈하다. */
export function plastic(color: string): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.55 });
}

/** 판 하나 — 보임을 바꿀 그룹, 글 면(캔버스를 못 만들면 텍스처 없는 바탕색), 지난 면 값. */
export interface Board<F> {
  readonly group: Group;
  readonly ctx: SignContext | null;
  readonly texture: CanvasTexture | null;
  readonly size: { readonly width: number; readonly height: number };
  face: F | null;
}

export interface Slot {
  readonly name: string;
  readonly width: number;
  readonly tall: number;
  readonly x: number;
  readonly y: number;
  /** 글 텍스처 폭(px) — 생략하면 `plateCanvasSize` 기본값(명판 폭 1024). 화면에 작게 보이는
   * 판은 과샘플링을 줄이려고 작은 값을 준다. */
  readonly textureWidth?: number;
}

/** 판 몸(`<name>-shell`) + 앞면 글 평면(`<name>-face`) — 판 가운데 (x, y), 뒷면이 그룹 z 0. */
export function makeBoard<F>(
  group: Group,
  slot: Slot,
  body: Material,
  fallback: string,
  options: SignPlateOptions,
): Board<F> {
  const size = plateCanvasSize(slot.width, slot.tall, slot.textureWidth);
  const surface = options.makeCanvas(size.width, size.height);
  const texture = surface === null ? null : new CanvasTexture(surface.canvas);
  if (texture !== null) {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = options.anisotropy;
  }
  const shell = slab([slot.width, slot.tall, PLATE_DEPTH], body, [
    slot.x,
    slot.y,
    PLATE_DEPTH / 2,
  ]);
  shell.name = `${slot.name}-shell`;
  shell.castShadow = false;
  const face = new Mesh(
    new PlaneGeometry(slot.width, slot.tall),
    texture === null
      ? plastic(fallback)
      : new MeshStandardMaterial({ map: texture, roughness: 0.55 }),
  );
  face.name = `${slot.name}-face`;
  face.position.set(slot.x, slot.y, PLATE_DEPTH + FACE_GAP);
  face.receiveShadow = true;
  group.add(shell, face);
  group.visible = false;
  return { group, ctx: surface?.ctx ?? null, texture, size, face: null };
}

/** 보임을 맞추고 바뀌었는지 돌려준다. */
export function show<F>(board: Board<F>, visible: boolean): boolean {
  if (board.group.visible === visible) return false;
  board.group.visible = visible;
  return true;
}

/** 지난 면과 값이 같으면 그리지 않고, 다르면 그리고 텍스처를 다시 올린다. */
export function paint<F>(
  board: Board<F>,
  face: F,
  same: (a: F | null, b: F | null) => boolean,
  draw: (ctx: SignContext, size: Board<F>["size"], face: F) => void,
): void {
  if (same(board.face, face)) return;
  board.face = face;
  if (board.ctx === null || board.texture === null) return;
  draw(board.ctx, board.size, face);
  board.texture.needsUpdate = true;
}
