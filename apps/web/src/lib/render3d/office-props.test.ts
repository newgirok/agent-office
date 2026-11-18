/**
 * 3D 가구 배치(`office-props.ts`) — 대부분 three 없이 배치 데이터만 본다. 가구가 4단계
 * 길·문·칸을 막지 않는 것이 시제품 배치보다 우선이다. "구역 바닥에 팀 색 깔개가 없다" 하나는
 * WebGL 없이 `buildRoom`·`buildRetroFurniture`(three-renderer.ts와 같은 함수)로 실제 장면
 * 메시를 보는 구조 검사다 — Kenney GLB 깔개(비동기 로드)·WebGL 렌더링 자체는 범위 밖.
 */

import {
  type BufferGeometry,
  Color,
  InstancedMesh,
  type Material,
  Mesh,
} from "three";
import { describe, expect, it } from "vitest";
import {
  DESKS,
  DOOR,
  OFFICE_HEIGHT,
  OFFICE_WIDTH,
  REST_SLOTS,
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  ZONE_SLOTS,
} from "../render/office-layout.ts";
import { WAYPOINTS } from "../render/office-paths.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { CAMERA_DIRECTION } from "../render/view-fit.ts";
import { PARTITION_SEGMENTS } from "./partition-layout.ts";
import { covers, crosses, overlaps, rectOf } from "./prop-rect-kit.ts";
import { buildRetroFurniture } from "./retro-build.ts";
import { buildRoom } from "./room.ts";
import {
  facingNormal,
  facingYaw,
  PROPS,
  SEATED_FACING,
} from "./office-props.ts";

const blocking = PROPS.filter((prop) => prop.blocks);
const WALLS = new Set(["wall", "wall-window", "wall-doorway"]);
/** 세로 통로 가운데 선(`office-paths.ts`)·캐릭터 몸 반폭(논리 px) — 통로를 걷는 몸이 안 닿을 여유. */
const VERTICAL_AISLES = [64, 210, 350] as const;
const BODY_HALF_WIDTH = 6;

/** `instanceof InstancedMesh`를 바로 쓰면 제네릭이 `any`로 좁혀져(sign-boards.ts의 `isMesh`와
 * 같은 이유) 뒤 `mesh.geometry` 접근이 lint에 걸린다 — 반환 타입에 제네릭을 직접 써서 비킨다. */
function isInstancedMesh(
  object: Mesh,
): object is InstancedMesh<BufferGeometry, Material | Material[]> {
  return object instanceof InstancedMesh;
}

describe("facing", () => {
  it("앞면 +z 기준 yaw — south 0, north π, east π/2, west −π/2", () => {
    expect(facingYaw("south")).toBe(0);
    expect(facingYaw("north")).toBeCloseTo(Math.PI);
    expect(facingYaw("east")).toBeCloseTo(Math.PI / 2);
    expect(facingYaw("west")).toBeCloseTo(-Math.PI / 2);
  });

  it("앉은 사람(east)이 카메라 쪽을 본다 — CRT 뒷면도 같은 쪽", () => {
    const n = facingNormal("east");
    const d = CAMERA_DIRECTION;
    expect(n.x * d.x + n.y * d.y + n.z * d.z).toBeGreaterThan(0);
    expect(facingNormal("north")).toEqual({ x: 0, y: 0, z: -1 });
    expect(SEATED_FACING).toBe("east");
  });
});

describe("PROPS", () => {
  it("모든 prop의 발자국이 480×288 안", () => {
    for (const item of PROPS) {
      const r = rectOf(item.at, item.footprint);
      expect(r.x0, JSON.stringify(item)).toBeGreaterThanOrEqual(0);
      expect(r.z0, JSON.stringify(item)).toBeGreaterThanOrEqual(0);
      expect(r.x1, JSON.stringify(item)).toBeLessThanOrEqual(OFFICE_WIDTH);
      expect(r.z1, JSON.stringify(item)).toBeLessThanOrEqual(OFFICE_HEIGHT);
    }
  });

  it("rug-rectangle이 회의실·문 앞 2개뿐", () => {
    expect(PROPS.filter((p) => p.model === "rug-rectangle")).toHaveLength(2);
  });

  it(
    "구역 바닥에 팀 색 깔개가 없다(9단계) — `buildRoom`·`buildRetroFurniture`(three-renderer.ts가 " +
      "쓰는 바로 그 함수)로 실제 장면 메시를 봐서, rug라는 이름이 없고 팀 색(TEAM_COLORS 강조색)을 " +
      "쓰는 메시는 칸막이 윗단 띠(`partition/partition-trim`)뿐이며 바닥(y 0)이 아니다. " +
      "Kenney GLB 깔개(rug-rectangle·rug-round, GLTFLoader로 비동기 로드라 여기서 못 본다)는 " +
      "회의실·문 앞 2개뿐임을 위 테스트가 본다 — 구역 수(4)와 안 맞는다.",
    () => {
      const room = buildRoom(() => null);
      const retro = buildRetroFurniture(PROPS, PARTITION_SEGMENTS);
      const meshes: Mesh[] = [];
      for (const group of [room, retro.group]) {
        group.traverse((o) => {
          if (o instanceof Mesh) meshes.push(o as Mesh);
        });
      }
      expect(meshes.length).toBeGreaterThan(0);
      for (const mesh of meshes) {
        expect(mesh.name.toLowerCase(), mesh.name).not.toContain("rug");
      }

      const accentHex = new Set(
        TEAM_COLORS.map((c) => new Color(c.accent).getHex()),
      );
      const sample = new Color();
      for (const mesh of meshes) {
        const materials = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const material of materials) {
          if (!("color" in material)) continue;
          expect(
            accentHex.has((material.color as Color).getHex()),
            mesh.name,
          ).toBe(false);
        }
        if (!isInstancedMesh(mesh) || mesh.instanceColor === null) continue;
        for (let i = 0; i < mesh.count; i += 1) {
          mesh.getColorAt(i, sample);
          if (!accentHex.has(sample.getHex())) continue;
          // 팀 색을 쓰는 유일한 인스턴스 메시는 칸막이 윗단 띠고, 바닥이 아니라 허리쯤(y > 0.5)이다.
          expect(mesh.name).toBe("partition/partition-trim");
          mesh.geometry.computeBoundingBox();
          expect(mesh.geometry.boundingBox?.min.y ?? 0).toBeGreaterThan(0.5);
        }
      }
      retro.dispose();
    },
  );

  it("자리마다 의자(멤버 chair-desk·리드 팀장 의자, at = seat)·컴퓨터(west — 사람 쪽) 하나, 문짝 책상은 24 + 리드 곁책상 4", () => {
    const at = (model: string, p: { x: number; y: number }) =>
      PROPS.filter(
        (q) => q.model === model && q.at.x === p.x && q.at.y === p.y,
      );
    for (const desk of DESKS) {
      const chair = desk.head ? "lead-chair" : "chair-desk";
      expect(at(chair, desk.seat), `desk ${desk.id}`).toHaveLength(1);
      expect(at(chair, desk.seat)[0]?.blocks).toBe(false);
    }
    expect(PROPS.filter((p) => p.model === "chair-desk")).toHaveLength(20);
    expect(PROPS.filter((p) => p.model === "lead-chair")).toHaveLength(4);
    expect(PROPS.filter((p) => p.model === "computer")).toHaveLength(24);
    expect(PROPS.filter((p) => p.model === "door-desk")).toHaveLength(28);
    for (const model of ["laptop", "desk"]) {
      expect(
        PROPS.filter((p) => p.model === model),
        model,
      ).toHaveLength(0);
    }
    const desks = PROPS.filter((p) => p.model === "door-desk");
    for (const computer of PROPS.filter((p) => p.model === "computer")) {
      expect(computer.facing).toBe("west");
      expect(computer.blocks).toBe(false);
      // 컴퓨터 발자국이 어느 문짝 책상 발자국 안(반올림 여유 0.5px).
      const top = rectOf(computer.at, computer.footprint, 0.5);
      const on = desks.some((d) => {
        const r = rectOf(d.at, d.footprint);
        return (
          r.x0 <= top.x0 && top.x1 <= r.x1 && r.z0 <= top.z0 && top.z1 <= r.z1
        );
      });
      expect(on, `computer@${computer.at.x},${computer.at.y}`).toBe(true);
    }
  });

  it("막는 prop(앞 칸막이 포함)이 길 간선·문·구역 칸·쉼 칸을 막지 않는다", () => {
    const points = [
      DOOR,
      ...Object.values(ZONE_SLOTS).flat(),
      ...REST_SLOTS.map((slot) => slot.point),
    ];
    const rects = blocking.map((p) => ({
      name: `${p.model}@${p.at.x},${p.at.y}`,
      rect: rectOf(p.at, p.footprint, 1),
    }));
    for (const { name, rect } of rects) {
      for (const [from, to] of WAYPOINTS.edges) {
        const a = WAYPOINTS.nodes[from];
        const b = WAYPOINTS.nodes[to];
        if (a === undefined || b === undefined) continue;
        expect(
          crosses(rect, a, b),
          `${name} × ${a.x},${a.y}→${b.x},${b.y}`,
        ).toBe(false);
      }
      for (const p of points) {
        expect(covers(rect, p), `${name} ⊃ ${p.x},${p.y}`).toBe(false);
      }
    }
  });

  it("바닥의 막는 발자국끼리 겹치지 않는다", () => {
    const rects = blocking
      .filter((p) => p.elevation === 0)
      .map((p) => rectOf(p.at, p.footprint, 1));
    rects.forEach((a, i) => {
      rects.slice(i + 1).forEach((b, j) => {
        expect(overlaps(a, b), `${i} × ${i + 1 + j}`).toBe(false);
      });
    });
  });

  it("세로 통로(x 64·210·350)에서 막는 바닥 발자국까지 몸 반폭 이상", () => {
    const floor = blocking
      .filter((p) => p.elevation === 0)
      .map((p) => rectOf(p.at, p.footprint));
    for (const x of VERTICAL_AISLES) {
      const ys = WAYPOINTS.edges.flatMap(([from, to]) => {
        const a = WAYPOINTS.nodes[from];
        const b = WAYPOINTS.nodes[to];
        return a?.x === x && b?.x === x ? [a.y, b.y] : [];
      });
      expect(ys.length, `aisle ${x}`).toBeGreaterThanOrEqual(6);
      const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
      for (const r of floor.filter((r) => r.z0 < y1 && y0 < r.z1)) {
        const gap = Math.max(r.x0 - x, x - r.x1);
        expect(gap, `aisle ${x} ↔ ${r.x0}~${r.x1}`).toBeGreaterThanOrEqual(
          BODY_HALF_WIDTH,
        );
      }
    }
  });

  it("북쪽 벽 조각이 x 0~480을 빈틈없이 덮고 문 조각이 DOOR.x를 품는다", () => {
    const north = PROPS.filter(
      (p) => WALLS.has(p.model) && p.facing === "south",
    )
      .map((p) => ({ model: p.model, rect: rectOf(p.at, p.footprint) }))
      .sort((a, b) => a.rect.x0 - b.rect.x0);
    let reach = 0;
    for (const piece of north) {
      expect(piece.rect.x0).toBeLessThanOrEqual(reach + 1e-9);
      reach = Math.max(reach, piece.rect.x1);
    }
    expect(north[0]?.rect.x0).toBeCloseTo(0);
    expect(reach).toBeCloseTo(OFFICE_WIDTH);
    const doors = north.filter((p) => p.model === "wall-doorway");
    expect(doors).toHaveLength(1);
    const door = doors[0]?.rect;
    expect(door !== undefined && door.x0 <= DOOR.x && DOOR.x <= door.x1).toBe(
      true,
    );
  });

  it("+N팀 판이 벽 조각 10번(300~330) 안 — 문 조각과 안 겹침", () => {
    expect(TEAM_OVERFLOW.x).toBeGreaterThanOrEqual(300);
    expect(TEAM_OVERFLOW.x + TEAM_OVERFLOW_SIZE.width).toBeLessThanOrEqual(330);
  });
});
