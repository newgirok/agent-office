/**
 * 구역 팻말 판 넷 + 북쪽 벽 `+N팀` 판 — 설계 §2.1. 판 모양(`signs.ts`) 앞면에 글 텍스처
 * (`CanvasTexture`, 그리기는 `sign-face.ts`)를 얹는다. 3D 판의 글이라 깊이로 가려지고 DOM
 * 오버레이(말풍선·아이콘)에 덮이지 않는다. 텍스처는 키가 바뀔 때만 다시 그린다(매 프레임
 * 캔버스 작업 0). 빈 구역 팻말·숨은 팀 0의 `+N팀` 판은 판째 숨긴다 — 보임이 바뀌면
 * `update`가 true를 돌려 부르는 쪽이 정적 그림자를 한 번 다시 굽는다.
 */

import {
  type BufferGeometry,
  CanvasTexture,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import {
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  TILE,
} from "../render/office-layout.ts";
import type { OfficeBoard } from "../render/team-seating.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";
import {
  SIGN_FRAME,
  SIGN_PLATE_HEIGHT,
  SIGN_PLATE_TALL,
  TEAM_PLAQUE_HEIGHT,
} from "../render/world-heights.ts";
import { SIGN_FOOTPRINTS, WALL_FACE } from "./office-props.ts";
import {
  drawPlaqueFace,
  drawZoneFace,
  FACE_COLORS,
  faceSize,
  sameZoneFace,
  samePlaqueFace,
  type PlaqueFace,
  type SignContext,
  type ZoneFace,
} from "./sign-face.ts";
import { CREAM_DEPTH, matte, plaqueShape, zoneSignShape } from "./signs.ts";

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

export interface SignBoards {
  readonly group: Group;
  /** 보드대로 판을 보이고 숨기고 바뀐 면만 다시 그린다. 어느 판이든 보임이 바뀌면 true. */
  update(board: OfficeBoard): boolean;
  /** 모든 면의 지난 키를 비운다 — 다음 `update`가 보이는 면을 다시 그린다(WebGL
   * 컨텍스트 복구 뒤 텍스처를 다시 올리려고). 보임은 건드리지 않는다. */
  invalidate(): void;
  dispose(): void;
}

interface Options {
  readonly makeCanvas: MakeSignCanvas;
  readonly anisotropy: number;
}

function isMesh(
  object: Object3D,
): object is Mesh<BufferGeometry, Material | Material[]> {
  return object instanceof Mesh;
}

/** 판 앞면 글 — 크림 판 앞면에서 이만큼 띄운다(같은 면에 겹쳐 깜빡이지 않게). */
const FACE_GAP = 0.002;

/** 판 하나 — 보임을 바꿀 그룹, 글 면(캔버스를 못 만들면 텍스처 없는 크림), 지난 면 값. */
interface Board<F> {
  readonly group: Group;
  readonly ctx: SignContext | null;
  readonly texture: CanvasTexture | null;
  readonly size: { readonly width: number; readonly height: number };
  face: F | null;
}

function makeBoard<F>(
  group: Group,
  width: number,
  tall: number,
  y: number,
  options: Options,
): Board<F> {
  const size = faceSize(width, tall);
  const surface = options.makeCanvas(size.width, size.height);
  const texture = surface === null ? null : new CanvasTexture(surface.canvas);
  if (texture !== null) {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = options.anisotropy;
  }
  const material =
    texture === null
      ? new MeshStandardMaterial({ color: FACE_COLORS.plate, roughness: 0.85 })
      : new MeshStandardMaterial({ map: texture, roughness: 0.85 });
  const face = new Mesh(
    new PlaneGeometry(width - 2 * SIGN_FRAME, tall - 2 * SIGN_FRAME),
    material,
  );
  face.name = "sign-face";
  face.position.set(0, y, CREAM_DEPTH / 2 + FACE_GAP);
  face.receiveShadow = true;
  group.add(face);
  group.visible = false;
  return { group, ctx: surface?.ctx ?? null, texture, size, face: null };
}

/** 보임을 맞추고 바뀌었는지 돌려준다. */
function show<F>(board: Board<F>, visible: boolean): boolean {
  if (board.group.visible === visible) return false;
  board.group.visible = visible;
  return true;
}

/** 지난 면과 값이 같으면 그리지 않고, 다르면 그리고 텍스처를 다시 올린다. */
function paint<F>(
  board: Board<F>,
  face: F,
  same: (a: F | null, b: F | null) => boolean,
  draw: (ctx: SignContext, face: F) => void,
): void {
  if (same(board.face, face)) return;
  board.face = face;
  if (board.ctx === null || board.texture === null) return;
  draw(board.ctx, face);
  board.texture.needsUpdate = true;
}

export function createSignBoards(options: Options): SignBoards {
  const group = new Group();
  const wood = matte("#8e5f3d");
  const cream = matte(FACE_COLORS.plate);
  const zones = SIGN_FOOTPRINTS.map(({ at, footprint }, z) => {
    const width = footprint.width / TILE;
    const frame = matte(TEAM_COLORS[z]?.accent ?? "#8e5f3d");
    const sign = zoneSignShape(width, { wood, frame, cream });
    sign.name = `zone-sign-${z}`;
    const p = worldOf(at);
    sign.position.set(p.x, 0, p.z);
    group.add(sign);
    return makeBoard<ZoneFace>(
      sign,
      width,
      SIGN_PLATE_TALL,
      SIGN_PLATE_HEIGHT,
      options,
    );
  });

  // `+N팀` 판 — 북쪽 벽, 문 조각 바로 왼쪽 조각.
  const width = TEAM_OVERFLOW_SIZE.width / TILE;
  const tall = TEAM_OVERFLOW_SIZE.height / TILE;
  const shape = plaqueShape(width, tall, { wood, cream });
  shape.name = "team-plaque";
  const at = worldOf({
    x: TEAM_OVERFLOW.x + TEAM_OVERFLOW_SIZE.width / 2,
    y: 0,
  });
  shape.position.set(at.x, TEAM_PLAQUE_HEIGHT, WALL_FACE + CREAM_DEPTH / 2);
  group.add(shape);
  const plaque = makeBoard<PlaqueFace>(shape, width, tall, 0, options);

  return {
    group,
    update(board) {
      let changed = false;
      zones.forEach((sign, z) => {
        const face = board.zones[z] ?? null;
        if (show(sign, face !== null)) changed = true;
        if (face === null) return;
        paint(sign, face, sameZoneFace, (ctx, f) =>
          drawZoneFace(ctx, sign.size, f),
        );
      });
      if (show(plaque, board.hiddenTeams > 0)) changed = true;
      if (board.hiddenTeams > 0) {
        const face: PlaqueFace = {
          hiddenTeams: board.hiddenTeams,
          waiting: board.hiddenTeamsWaiting,
        };
        paint(plaque, face, samePlaqueFace, (ctx, f) =>
          drawPlaqueFace(ctx, plaque.size, f),
        );
      }
      return changed;
    },
    invalidate() {
      for (const z of zones) z.face = null;
      plaque.face = null;
    },
    dispose() {
      const materials = new Set<Material>();
      group.traverse((object) => {
        if (!isMesh(object)) return;
        object.geometry.dispose();
        const list = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of list) materials.add(material);
      });
      for (const material of materials) material.dispose();
      for (const board of [...zones, plaque]) board.texture?.dispose();
      group.clear();
    },
  };
}
