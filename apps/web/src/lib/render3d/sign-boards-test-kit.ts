/**
 * 명판 테스트 도구(`sign-boards.test.ts`·`sign-boards-place.test.ts`) — 가짜 캔버스가
 * 캔버스마다 그리기 호출 수·마지막 글꼴을 센다. jsdom 문서가 필요하다.
 */

import { Mesh, MeshStandardMaterial, type Object3D, Texture } from "three";
import type { OfficeBoard, ZoneSign } from "../render/team-seating.ts";
import { createSignBoards, type MakeSignCanvas } from "./sign-boards.ts";
import type { SignContext } from "./sign-face.ts";

export interface Recorded {
  ops: number;
  font: string;
}

/** 캔버스마다 그리기 호출 수·마지막 글꼴. */
export function countingCanvas(): {
  make: MakeSignCanvas;
  ops: Map<HTMLCanvasElement, Recorded>;
} {
  const ops = new Map<HTMLCanvasElement, Recorded>();
  const make: MakeSignCanvas = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const rec: Recorded = { ops: 0, font: "" };
    ops.set(canvas, rec);
    const bump = (): void => {
      rec.ops += 1;
      rec.font = ctx.font;
    };
    const ctx: SignContext = {
      font: "",
      fillStyle: "",
      textAlign: "start",
      textBaseline: "alphabetic",
      clearRect: bump,
      fillRect: bump,
      fillText: bump,
      measureText: (s) => ({ width: s.length * 40 }),
    };
    return { canvas, ctx };
  };
  return { make, ops };
}

export function sign(name: string, over: Partial<ZoneSign> = {}): ZoneSign {
  return { name, hidden: 0, hiddenWaiting: false, ...over };
}

export function board(
  zones: readonly (ZoneSign | null)[],
  hiddenTeams = 0,
  hiddenTeamsWaiting = false,
): OfficeBoard {
  return { zones, hiddenTeams, hiddenTeamsWaiting };
}

export function meshOf(root: Object3D | undefined, name: string): Mesh | null {
  const found = root?.getObjectByName(name);
  return found instanceof Mesh ? found : null;
}

export function standard(mesh: Mesh | null): MeshStandardMaterial | null {
  const material: unknown = mesh?.material;
  return material instanceof MeshStandardMaterial ? material : null;
}

export function textureOf(
  root: Object3D | undefined,
  name: string,
): Texture | null {
  const map = standard(meshOf(root, name))?.map;
  return map instanceof Texture ? map : null;
}

export function setup(make: MakeSignCanvas = countingCanvas().make) {
  const boards = createSignBoards({ makeCanvas: make, anisotropy: 4 });
  boards.group.updateMatrixWorld(true);
  const part = (name: string) => boards.group.getObjectByName(name);
  const zones = [0, 1, 2, 3].map((z) => part(`zone-sign-${z}`));
  const tabs = [0, 1, 2, 3].map((z) => part(`zone-tab-${z}`));
  return { boards, part, zones, tabs, plaque: part("team-plaque") };
}

/** 텍스처 캔버스의 기록. */
export function recOf(
  ops: ReadonlyMap<HTMLCanvasElement, Recorded>,
  texture: Texture | null,
): Recorded | undefined {
  for (const [canvas, rec] of ops) if (canvas === texture?.image) return rec;
  return undefined;
}
