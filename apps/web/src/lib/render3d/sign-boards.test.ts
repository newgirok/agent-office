// @vitest-environment jsdom
/**
 * 팻말 판(`sign-boards.ts`) — three 객체만(WebGL 없음). 가짜 캔버스가 그리기 호출을 센다.
 */

import {
  Color,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Texture,
} from "three";
import { describe, expect, it, vi } from "vitest";
import type { OfficeBoard, ZoneSign } from "../render/team-seating.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { createSignBoards, type MakeSignCanvas } from "./sign-boards.ts";
import type { SignContext } from "./sign-face.ts";

/** 캔버스마다 그리기 호출 수. */
function countingCanvas(): {
  make: MakeSignCanvas;
  ops: Map<HTMLCanvasElement, number>;
} {
  const ops = new Map<HTMLCanvasElement, number>();
  const make: MakeSignCanvas = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    ops.set(canvas, 0);
    const bump = (): void => {
      ops.set(canvas, (ops.get(canvas) ?? 0) + 1);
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

/** 텍스처 캔버스의 그리기 호출 수. */
function opsOf(
  ops: ReadonlyMap<HTMLCanvasElement, number>,
  texture: Texture | null,
): number | undefined {
  for (const [canvas, n] of ops) if (canvas === texture?.image) return n;
  return undefined;
}

function sign(name: string, over: Partial<ZoneSign> = {}): ZoneSign {
  return { name, hidden: 0, hiddenWaiting: false, ...over };
}

function board(
  zones: readonly (ZoneSign | null)[],
  hiddenTeams = 0,
): OfficeBoard {
  return { zones, hiddenTeams, hiddenTeamsWaiting: false };
}

function faceTexture(root: Object3D | undefined): Texture | null {
  let found: Texture | null = null;
  root?.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
      if (o.material.map instanceof Texture) found = o.material.map;
    }
  });
  return found;
}

function setup(make: MakeSignCanvas = countingCanvas().make) {
  const boards = createSignBoards({ makeCanvas: make, anisotropy: 4 });
  const part = (name: string) => boards.group.getObjectByName(name);
  const zones = [0, 1, 2, 3].map((z) => part(`zone-sign-${z}`));
  return { boards, part, zones, plaque: part("team-plaque") };
}

const AB = board([sign("a"), null, sign("b"), null]);

describe("createSignBoards", () => {
  it("처음엔 구역 판 넷·+N팀 판 모두 안 보임", () => {
    const { zones, plaque } = setup();
    for (const z of zones) expect(z?.visible).toBe(false);
    expect(plaque?.visible).toBe(false);
  });

  it("팀 있는 구역만 보이고, 보임이 바뀌면 true", () => {
    const { boards, zones, plaque } = setup();
    expect(boards.update(AB)).toBe(true);
    expect(zones.map((z) => z?.visible)).toEqual([true, false, true, false]);
    expect(plaque?.visible).toBe(false);
  });

  it("같은 보드를 다시 주면 false — 다시 그리지 않는다(Review Focus 2)", () => {
    const { make, ops } = countingCanvas();
    const { boards, zones } = setup(make);
    boards.update(AB);
    const before = [...ops.values()];
    const version = faceTexture(zones[0])?.version;
    expect(boards.update(board([sign("a"), null, sign("b"), null]))).toBe(
      false,
    );
    expect([...ops.values()]).toEqual(before);
    expect(faceTexture(zones[0])?.version).toBe(version);
  });

  it("0번 이름만 바뀌면 0번만 다시 그린다", () => {
    const { make, ops } = countingCanvas();
    const { boards, zones } = setup(make);
    boards.update(AB);
    const t0 = faceTexture(zones[0]);
    const t2 = faceTexture(zones[2]);
    const v0 = t0?.version ?? -1;
    const c2 = opsOf(ops, t2);
    const c0 = opsOf(ops, t0) ?? 0;
    expect(boards.update(board([sign("c"), null, sign("b"), null]))).toBe(
      false,
    );
    expect(t0?.version).toBe(v0 + 1);
    expect(opsOf(ops, t0)).toBeGreaterThan(c0);
    expect(c2).toBeDefined();
    expect(opsOf(ops, t2)).toBe(c2);
  });

  it("invalidate 뒤 같은 보드 — 보이는 면만 다시 그리고 version이 오르며, 보임 결과는 그대로", () => {
    const { make, ops } = countingCanvas();
    const { boards, zones, plaque } = setup(make);
    const withPlaque = board(AB.zones, 2);
    boards.update(withPlaque);
    const t0 = faceTexture(zones[0]);
    const t1 = faceTexture(zones[1]);
    const tp = faceTexture(plaque);
    const v0 = t0?.version ?? -1;
    const vp = tp?.version ?? -1;
    const v1 = t1?.version;
    const c0 = opsOf(ops, t0) ?? 0;
    const c1 = opsOf(ops, t1);

    boards.invalidate();
    expect(boards.update(withPlaque)).toBe(false);

    expect(t0?.version).toBe(v0 + 1);
    expect(tp?.version).toBe(vp + 1);
    expect(opsOf(ops, t0)).toBeGreaterThan(c0);
    expect(t1?.version).toBe(v1); // 빈 구역(숨은 판)은 그리지 않는다
    expect(opsOf(ops, t1)).toBe(c1);
    expect(zones.map((z) => z?.visible)).toEqual([true, false, true, false]);
    expect(plaque?.visible).toBe(true);

    expect(boards.update(withPlaque)).toBe(false); // 한 번 다시 그린 뒤엔 또 안 그린다
    expect(t0?.version).toBe(v0 + 1);
  });

  it("숨은 팀이 생기면 +N팀 판이 보이고 true", () => {
    const { boards, plaque } = setup();
    boards.update(AB);
    expect(boards.update(board(AB.zones, 2))).toBe(true);
    expect(plaque?.visible).toBe(true);
  });

  it("Task B3 — 같은 숨은 팀 수를 두 번 주면 +N팀 판 면 값을 다시 그리지 않는다(매 틱 새로 만들지 않음)", () => {
    const { make, ops } = countingCanvas();
    const { boards, plaque } = setup(make);
    boards.update(board(AB.zones, 2));
    const texture = faceTexture(plaque);
    const before = opsOf(ops, texture);
    const version = texture?.version;

    expect(boards.update(board(AB.zones, 2))).toBe(false);

    expect(opsOf(ops, texture)).toBe(before);
    expect(texture?.version).toBe(version);
  });

  it("구역 z 테두리 = TEAM_COLORS[z].accent", () => {
    const { part } = setup();
    for (let z = 0; z < 4; z += 1) {
      const frame = part(`zone-sign-${z}`)?.getObjectByName("sign-frame");
      expect(frame instanceof Mesh).toBe(true);
      if (!(frame instanceof Mesh)) continue;
      const material: unknown = frame.material;
      expect(material instanceof MeshStandardMaterial).toBe(true);
      if (!(material instanceof MeshStandardMaterial)) continue;
      const accent = TEAM_COLORS[z]?.accent ?? "";
      expect(material.color.getHex()).toBe(new Color(accent).getHex());
    }
  });

  it("캔버스를 못 만들어도 던지지 않고 보임 규칙은 그대로", () => {
    const { boards, zones, plaque } = setup(() => null);
    expect(boards.update(board(AB.zones, 1))).toBe(true);
    expect(zones.map((z) => z?.visible)).toEqual([true, false, true, false]);
    expect(plaque?.visible).toBe(true);
    expect(faceTexture(zones[0])).toBeNull();
  });

  it("dispose — 텍스처 다섯을 모두 놓는다", () => {
    const spy = vi.spyOn(Texture.prototype, "dispose");
    const { boards } = setup();
    boards.dispose();
    expect(spy).toHaveBeenCalledTimes(5);
    spy.mockRestore();
  });
});
