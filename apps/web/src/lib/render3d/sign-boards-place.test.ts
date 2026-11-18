// @vitest-environment jsdom
/**
 * 명판 자리·색·크기(`sign-boards.ts`) — 앞 칸막이 앞면·윗단 아래, 검정 몸·팀 색 띠, 카드 자리
 * (자리 이름표를 피함), 960×608 앱에서 대문자 높이 ≥ 7 CSS px(9단계 설계 §2 판정). three
 * 객체만(WebGL 없음).
 */

import { Box3, Color, Mesh, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { DESKS } from "../render/office-layout.ts";
import { ROLE_ICON_BIG_CSS_PIXEL } from "../render/overlay-icon.ts";
import { LABEL_MAX_LOGICAL } from "../render/overlay-label.ts";
import { ROLE_ICON_ART } from "../render/role-icon-art.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import {
  CAMERA_DIRECTION,
  fitView,
  OVERLAY_REACH,
  worldOf,
} from "../render/view-fit.ts";
import { PROPS } from "./office-props.ts";
import { FRONT_PARTITIONS, PARTITION_SEGMENTS } from "./partition-layout.ts";
import { buildRetroFurniture } from "./retro-build.ts";
import { PARTITION, PARTITION_HEIGHT } from "./retro-props.ts";
import { CAP_HEIGHT, PLATE_COLORS } from "./sign-face.ts";
import {
  board,
  countingCanvas,
  meshOf,
  recOf,
  setup,
  sign,
  standard,
  textureOf,
} from "./sign-boards-test-kit.ts";

const TRIM_BOTTOM =
  PARTITION_HEIGHT -
  (PARTITION.parts.find((p) => p.name === "partition-trim")?.size[1] ?? 0);
const PANEL_HALF_DEPTH =
  (PARTITION.parts.find((p) => p.name === "partition-panel")?.size[2] ?? 0) / 2;

describe("명판 자리·색", () => {
  it("앞 칸막이 앞면(카메라 쪽 법선)·윗단 바로 아래에 붙는다", () => {
    const { zones } = setup();
    FRONT_PARTITIONS.forEach((front, z) => {
      const face = meshOf(zones[z], "nameplate-face");
      expect(face, `zone ${z}`).not.toBeNull();
      if (face === null) return;
      const box = new Box3().setFromObject(face);
      const wall = worldOf(front.at);
      expect((box.min.x + box.max.x) / 2).toBeCloseTo(wall.x);
      // 칸막이 패널 앞면보다 카메라 쪽(+z), 그러나 칸막이 발자국 바로 앞.
      expect(box.min.z).toBeGreaterThan(wall.z + PANEL_HALF_DEPTH);
      expect(box.max.z).toBeLessThan(wall.z + 0.2);
      expect(box.max.y).toBeLessThanOrEqual(TRIM_BOTTOM);
      expect(box.max.y).toBeGreaterThan(TRIM_BOTTOM - 0.1);
      const normal = new Vector3(0, 0, 1).transformDirection(face.matrixWorld);
      expect(normal.z).toBeCloseTo(1);
    });
  });

  it("몸은 검정, 아래 띠 = TEAM_COLORS[z].accent, 카드는 명판 왼쪽 끝 앞에 꽂힌다", () => {
    const { zones, tabs } = setup();
    for (let z = 0; z < 4; z += 1) {
      const shell = standard(meshOf(zones[z], "nameplate-shell"));
      expect(shell?.color.getHex()).toBe(
        new Color(PLATE_COLORS.black.base).getHex(),
      );
      const strip = standard(meshOf(zones[z], "nameplate-strip"));
      expect(strip?.color.getHex()).toBe(
        new Color(TEAM_COLORS[z]?.accent ?? "").getHex(),
      );
      const plate = new Box3().setFromObject(
        meshOf(zones[z], "nameplate-face") ?? new Mesh(),
      );
      const stripBox = new Box3().setFromObject(
        meshOf(zones[z], "nameplate-strip") ?? new Mesh(),
      );
      expect(stripBox.max.y).toBeCloseTo(plate.min.y);
      const tab = new Box3().setFromObject(
        meshOf(tabs[z], "tab-face") ?? new Mesh(),
      );
      expect(tab.min.x).toBeCloseTo(plate.min.x);
      expect(tab.min.y).toBeGreaterThan(plate.min.y);
      expect(tab.max.y).toBeLessThan(plate.max.y);
      expect(tab.min.z).toBeGreaterThan(plate.max.z);
    }
  });
});

/** 화면 사각형 겹친 넓이. */
interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return Math.max(0, w) * Math.max(0, h);
}

describe("카드가 자리 이름표를 피한다 — Review Focus 1", () => {
  it("960×608 앱에서 카드가 그 구역 자리 이름표(역할 아이콘 포함) 자리와 10% 넘게 겹치지 않는다", () => {
    // 카드는 멤버 다섯 자리가 다 찼을 때만 보이므로 그 구역 여섯 자리 이름표가 늘 함께 있다.
    const { tabs } = setup();
    const fit = fitView(960, 576);
    const s = fit.logicalScale;
    const icon =
      Math.max(
        ...Object.values(ROLE_ICON_ART).flatMap((art) =>
          art.rows.map((row) => row.length),
        ),
      ) *
        ROLE_ICON_BIG_CSS_PIXEL +
      2;
    tabs.forEach((tab, z) => {
      const box = new Box3().setFromObject(
        meshOf(tab, "tab-face") ?? new Mesh(),
      );
      const corners = [box.min.x, box.max.x].flatMap((x) =>
        [box.min.y, box.max.y].map((y) => fit.project({ x, y, z: box.max.z })),
      );
      const card: Rect = {
        x0: Math.min(...corners.map((p) => p.x)),
        x1: Math.max(...corners.map((p) => p.x)),
        y0: Math.min(...corners.map((p) => p.y)),
        y1: Math.max(...corners.map((p) => p.y)),
      };
      const area = (card.x1 - card.x0) * (card.y1 - card.y0);
      for (const desk of DESKS.filter((d) => d.zone === z)) {
        const foot = fit.project(worldOf(desk.seat));
        const label: Rect = {
          x0: foot.x - 2 * s - icon,
          x1: foot.x - 2 * s + LABEL_MAX_LOGICAL * s,
          y0: foot.y + s,
          y1: foot.y + s + OVERLAY_REACH.belowPx,
        };
        expect(
          overlap(card, label) / area,
          `zone ${z} desk ${desk.id}`,
        ).toBeLessThanOrEqual(0.1);
      }
    });
  });
});

describe("카드가 앞 구역 가구에 가리지 않는다 — Review Focus 1", () => {
  it("카드 면에서 카메라 쪽으로 쏜 선이 가구(앞 구역 뒷줄 CRT 등)에 닿지 않는다", () => {
    // 뒤 구역(Z0·Z1) 명판 오른쪽 끝은 앞 구역 먼 열 위 자리 CRT에 가린다 — 창 크기와 상관없다.
    const built = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
    const furniture = built.group;
    furniture.updateMatrixWorld(true);
    const { tabs } = setup();
    const toCamera = new Vector3(
      CAMERA_DIRECTION.x,
      CAMERA_DIRECTION.y,
      CAMERA_DIRECTION.z,
    ).normalize();
    const ray = new Raycaster();
    tabs.forEach((tab, z) => {
      const box = new Box3().setFromObject(
        meshOf(tab, "tab-face") ?? new Mesh(),
      );
      let hits = 0;
      for (let i = 0; i <= 4; i += 1) {
        for (let j = 0; j <= 4; j += 1) {
          const x = box.min.x + ((box.max.x - box.min.x) * i) / 4;
          const y = box.min.y + ((box.max.y - box.min.y) * j) / 4;
          ray.set(new Vector3(x, y, box.max.z + 0.01), toCamera);
          if (ray.intersectObject(furniture, true).length > 0) hits += 1;
        }
      }
      expect(hits, `zone ${z}`).toBe(0);
    });
    built.dispose();
  });
});

describe("크기 판정 — 960×608 앱(사무실 영역 960×576)에서 대문자 높이 ≥ 7 CSS px", () => {
  it.each([
    [960, 576],
    [960, 608],
  ])("%i×%i", (width, height) => {
    const { make, ops } = countingCanvas();
    const { boards, zones } = setup(make);
    boards.update(
      board([sign("demo-pricing"), sign("b"), sign("c"), sign("d")]),
    );
    const fit = fitView(width, height);
    for (const zone of zones) {
      const face = meshOf(zone, "nameplate-face");
      const texture = textureOf(zone, "nameplate-face");
      const rec = recOf(ops, texture);
      const canvas: unknown = texture?.image;
      if (face === null || !(canvas instanceof HTMLCanvasElement)) {
        throw new Error("명판 면 없음");
      }
      const px = Number(/600 (\d+)px/.exec(rec?.font ?? "")?.[1]);
      const box = new Box3().setFromObject(face);
      const tall = box.max.y - box.min.y;
      const cap = CAP_HEIGHT * (px / canvas.height) * tall;
      const center = box.getCenter(new Vector3());
      const bottom = fit.project({
        x: center.x,
        y: center.y - cap / 2,
        z: box.max.z,
      });
      const top = fit.project({
        x: center.x,
        y: center.y + cap / 2,
        z: box.max.z,
      });
      expect(bottom.y - top.y).toBeGreaterThanOrEqual(7);
    }
  });
});
