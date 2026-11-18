/**
 * 방 — three 객체만(WebGL 없음). 캔버스가 없으면(테스트·Node) 카펫은 무늬 없이 바탕색만.
 * 8단계: 방 밖은 같은 건물 층 바닥, 벽 두께·남동 낮은 벽, 형광등 빛(설계 §2·§3).
 */

import {
  type BufferGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  SRGBColorSpace,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { DOOR, TILE } from "../render/office-layout.ts";
import { CAMERA_DIRECTION, ROOM, fitView } from "../render/view-fit.ts";
import { applyViewFit } from "./camera-rig.ts";
import { buildRoom } from "./room.ts";
import { CUT_WALL_HEIGHT, DOOR_OPENING, wallShellBoxes } from "./room-walls.ts";

const room = buildRoom(() => null);

type AnyMesh = Mesh<BufferGeometry, Material | Material[]>;

function isMesh(object: Object3D | undefined): object is AnyMesh {
  return object instanceof Mesh;
}

function meshes(root: Object3D): AnyMesh[] {
  const found: AnyMesh[] = [];
  root.traverse((o) => {
    if (isMesh(o)) found.push(o);
  });
  return found;
}

function materialsOf(mesh: AnyMesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function named(name: string): AnyMesh {
  const mesh = room.getObjectByName(name);
  if (!isMesh(mesh)) throw new Error(`${name} 없음`);
  return mesh;
}

/** sRGB HSL — 손으로 고른 팔레트 값과 같은 공간에서 비교(기본은 선형 공간). */
function hsl(color: Color): { h: number; s: number; l: number } {
  return color.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
}

/** sRGB 0~255 채널. */
function rgb(color: Color): [number, number, number] {
  const hex = color.getHex();
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

describe("건물 바닥", () => {
  const floor = named("building-floor");
  floor.geometry.computeBoundingBox();
  const box = floor.geometry.boundingBox;
  if (box === null) throw new Error("bounding box 없음");
  const min = box.min.clone().add(floor.position);
  const max = box.max.clone().add(floor.position);

  it("방 바닥 윗면(y 0)보다 조금 아래의 수평 판", () => {
    expect(max.y - min.y).toBeLessThan(1e-9);
    expect(min.y).toBeLessThan(0);
    expect(min.y).toBeGreaterThan(-0.05);
  });

  describe.each([
    [960, 608],
    [480, 320],
    [1920, 1009],
    [1920, 420],
    [960, 576],
    [480, 288],
    [1920, 977],
    [1920, 388],
    [3840, 600],
  ])("%i×%i", (width, height) => {
    it("카메라 절두체 네 모서리의 바닥 투영을 모두 덮는다", () => {
      const camera = new OrthographicCamera();
      applyViewFit(camera, fitView(width, height));
      for (const [nx, ny] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const near = new Vector3(nx, ny, -1).unproject(camera);
        // 시선은 −CAMERA_DIRECTION — 바닥 판 높이까지 내려간 점.
        const t = (near.y - min.y) / CAMERA_DIRECTION.y;
        const x = near.x - CAMERA_DIRECTION.x * t;
        const z = near.z - CAMERA_DIRECTION.z * t;
        const where = `${nx},${ny} → ${x.toFixed(1)},${z.toFixed(1)}`;
        expect(x, where).toBeGreaterThan(min.x);
        expect(x, where).toBeLessThan(max.x);
        expect(z, where).toBeGreaterThan(min.z);
        expect(z, where).toBeLessThan(max.z);
      }
    });
  });

  it("방 안 카펫은 그레이지 #9b9388, 건물 바닥은 그보다 어둡고 회색에 가깝다", () => {
    const top = materialsOf(named("room-floor"))[2];
    const outside = materialsOf(floor)[0];
    if (!(top instanceof MeshStandardMaterial)) throw new Error("윗면 재질");
    if (!(outside instanceof MeshBasicMaterial)) throw new Error("건물 재질");
    expect(`#${top.color.getHexString()}`).toBe("#9b9388");
    const inside = hsl(top.color);
    const out = hsl(outside.color);
    expect(out.l).toBeLessThan(inside.l - 0.08);
    expect(out.s).toBeLessThanOrEqual(inside.s);
  });
});

describe("벽", () => {
  const boxes = wallShellBoxes();
  const t = ROOM.wallThickness;

  it("벽 두께 > 0 — 상자마다 벽 선에 수직인 폭이 두께", () => {
    expect(t).toBeGreaterThan(0);
    for (const b of boxes) {
      const across =
        b.side === "north" || b.side === "south"
          ? b.max.z - b.min.z
          : b.max.x - b.min.x;
      expect(across, b.side).toBeCloseTo(t, 9);
    }
  });

  it("남·동쪽 벽 높이 < 북·서쪽 벽 높이", () => {
    expect(CUT_WALL_HEIGHT).toBeLessThan(ROOM.wallHeight);
    for (const b of boxes) {
      const tall = b.side === "north" || b.side === "west";
      expect(b.max.y, b.side).toBeCloseTo(
        tall ? ROOM.wallHeight : CUT_WALL_HEIGHT,
        9,
      );
    }
    for (const side of ["north", "west", "south", "east"] as const) {
      expect(
        boxes.some((b) => b.side === side),
        side,
      ).toBe(true);
    }
  });

  it("벽은 방 밖(바닥 가장자리 바깥)에 서고, 남·동 낮은 벽이 바닥 전체 길이를 막는다", () => {
    for (const b of boxes) {
      if (b.side === "north") expect(b.max.z).toBeLessThanOrEqual(1e-9);
      if (b.side === "west") expect(b.max.x).toBeLessThanOrEqual(1e-9);
      if (b.side === "south")
        expect(b.min.z).toBeGreaterThanOrEqual(ROOM.depth);
      if (b.side === "east") expect(b.min.x).toBeGreaterThanOrEqual(ROOM.width);
    }
    const south = boxes.filter((b) => b.side === "south");
    expect(Math.min(...south.map((b) => b.min.x))).toBeLessThanOrEqual(0);
    expect(Math.max(...south.map((b) => b.max.x))).toBeGreaterThanOrEqual(
      ROOM.width,
    );
  });

  it("북쪽 벽은 문 자리(문 위 끝 아래)를 비운다", () => {
    const doorX = DOOR.x / TILE;
    expect(DOOR_OPENING.left).toBeLessThan(doorX);
    expect(DOOR_OPENING.right).toBeGreaterThan(doorX);
    for (const b of boxes.filter((box) => box.side === "north")) {
      const overlapsDoor =
        b.min.x < DOOR_OPENING.right && b.max.x > DOOR_OPENING.left;
      if (overlapsDoor)
        expect(b.min.y).toBeGreaterThanOrEqual(DOOR_OPENING.top);
    }
  });

  it("벽 몸·단면 윗면은 각각 Mesh 하나(병합 — 그리기 호출이 상자 수만큼 늘지 않음)", () => {
    const shell = meshes(room).filter((m) => m.name.startsWith("wall-shell"));
    expect(shell.map((m) => m.name).sort()).toEqual([
      "wall-shell-body",
      "wall-shell-cap",
    ]);
  });
});

it("3D 장면에 투명 판이 없다(어둡게 하기는 CSS 비네트)", () => {
  for (const mesh of meshes(room)) {
    for (const material of materialsOf(mesh)) {
      expect(material.transparent, mesh.name).toBe(false);
    }
  }
});

describe("빛 — 형광등(차가운 흰빛, 낮은 대비)", () => {
  const directionals: DirectionalLight[] = [];
  const hemis: HemisphereLight[] = [];
  room.traverse((o) => {
    if (o instanceof DirectionalLight) directionals.push(o);
    if (o instanceof HemisphereLight) hemis.push(o);
  });
  const sun = directionals.find((l) => l.castShadow);
  const fill = directionals.find((l) => !l.castShadow);

  it("주광은 차가운 흰빛 — 세 채널 모두 밝고 파랑이 빨강 이상", () => {
    if (sun === undefined) throw new Error("주광 없음");
    const [r, g, b] = rgb(sun.color);
    expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(0xe8);
    expect(b).toBeGreaterThanOrEqual(r);
  });

  it("그림자 대비를 낮춘다(진하기 < 1)", () => {
    expect(sun?.shadow.intensity ?? 1).toBeLessThan(1);
  });

  it("보조광은 거의 흰빛이고 주광보다 훨씬 약하다", () => {
    if (sun === undefined || fill === undefined) throw new Error("빛 없음");
    const [r, g, b] = rgb(fill.color);
    expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(0xd8);
    expect(b).toBeGreaterThanOrEqual(r);
    expect(fill.intensity).toBeLessThan(sun.intensity * 0.4);
  });

  it("하늘빛은 위·아래 차이가 작다(균일한 형광등) — 땅 색이 어둡지 않다", () => {
    expect(hemis).toHaveLength(1);
    const hemi = hemis[0];
    if (hemi === undefined) return;
    const [r, , b] = rgb(hemi.color);
    expect(b).toBeGreaterThanOrEqual(r);
    expect(hsl(hemi.groundColor).l).toBeGreaterThanOrEqual(0.4);
  });
});
