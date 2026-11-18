/**
 * 모니터 화면(상태 불빛) — three 객체만(WebGL 없음). 책상마다 인스턴스 하나(그리기 호출 1),
 * 상태색은 인스턴스 색이고 바뀐 책상만 고친다. 자리는 CRT 뒷면(카메라 쪽, 8단계).
 */

import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { DESKS } from "../render/office-layout.ts";
import type { MonitorScreen } from "../render/frame-kinds.ts";
import { CAMERA_DIRECTION, worldOf } from "../render/view-fit.ts";
import { createMonitorScreens, MONITOR_COLORS } from "./monitor-screens.ts";
import { COMPUTER_OFFSET, STATUS_LIGHT } from "./retro-desks.ts";

function allOff(): MonitorScreen[] {
  return DESKS.map(() => "off");
}

function lightsOf(group: { readonly children: readonly unknown[] }) {
  const mesh = group.children.find(
    (c): c is InstancedMesh => c instanceof InstancedMesh,
  );
  if (mesh === undefined) throw new Error("불빛 InstancedMesh 없음");
  return mesh;
}

function colorAt(mesh: InstancedMesh, i: number): number {
  const color = new Color();
  mesh.getColorAt(i, color);
  return color.getHex();
}

const hex = (screen: MonitorScreen) =>
  new Color(MONITOR_COLORS[screen]).getHex();

describe("MONITOR_COLORS", () => {
  it("7색이 서로 다르고 alert·error·check가 상태색", () => {
    const values = Object.values(MONITOR_COLORS).map((c) => c.toLowerCase());
    expect(values).toHaveLength(7);
    expect(new Set(values).size).toBe(7);
    expect(MONITOR_COLORS.alert.toLowerCase()).toBe("#ffd23f");
    expect(MONITOR_COLORS.error.toLowerCase()).toBe("#c2413a");
    expect(MONITOR_COLORS.check.toLowerCase()).toBe("#4e7447");
  });
});

describe("createMonitorScreens", () => {
  it("InstancedMesh 하나에 책상마다 인스턴스, 처음은 모두 off — 빛·톤 매핑을 안 받는 재질", () => {
    const screens = createMonitorScreens();
    const mesh = lightsOf(screens.group);
    expect(screens.group.children).toHaveLength(1);
    expect(mesh.count).toBe(DESKS.length);
    expect(mesh.material).toBeInstanceOf(MeshBasicMaterial);
    if (mesh.material instanceof MeshBasicMaterial) {
      expect(mesh.material.toneMapped).toBe(false);
    }
    DESKS.forEach((_, i) => expect(colorAt(mesh, i)).toBe(hex("off")));
    screens.dispose();
  });

  it("불빛은 CRT 뒷면 — 책상 가운데 + 동쪽, 면이 카메라 쪽을 본다", () => {
    const screens = createMonitorScreens();
    const mesh = lightsOf(screens.group);
    const m = new Matrix4();
    const position = new Vector3();
    const rotation = new Quaternion();
    DESKS.forEach((desk, i) => {
      mesh.getMatrixAt(i, m);
      m.decompose(position, rotation, new Vector3());
      const center = worldOf({
        x: desk.seat.x + COMPUTER_OFFSET.x,
        y: desk.seat.y + COMPUTER_OFFSET.y,
      });
      // 컴퓨터는 서쪽(사람)을 보므로 뒤(−z 로컬)는 동쪽(+x).
      expect(position.x).toBeCloseTo(center.x - STATUS_LIGHT.at[2]);
      expect(position.y).toBeCloseTo(STATUS_LIGHT.at[1]);
      // 로컬 x(북쪽 끝 CRT)는 월드 z — 서쪽을 볼 때 로컬 +x가 남쪽(+z).
      expect(position.z).toBeCloseTo(center.z + STATUS_LIGHT.at[0]);
      const normal = new Vector3(0, 0, 1).applyQuaternion(rotation);
      expect(normal.x).toBeCloseTo(1);
      const d = CAMERA_DIRECTION;
      expect(normal.x * d.x + normal.y * d.y + normal.z * d.z).toBeGreaterThan(
        0,
      );
    });
    screens.dispose();
  });

  it("같은 배열로 두 번 set → 두 번째는 색 버퍼를 다시 올리지 않는다", () => {
    const screens = createMonitorScreens();
    const mesh = lightsOf(screens.group);
    const next = allOff();
    next[3] = "alert";
    next[7] = "text";
    screens.set(next);
    const version = mesh.instanceColor?.version;
    screens.set([...next]);
    expect(mesh.instanceColor?.version).toBe(version);
    screens.dispose();
  });

  it("[3]·[9] alert → 그 인스턴스만 alert 색", () => {
    const screens = createMonitorScreens();
    const mesh = lightsOf(screens.group);
    const before = mesh.instanceColor?.version ?? 0;
    const next = allOff();
    next[3] = "alert";
    next[9] = "alert";
    screens.set(next);
    expect(mesh.instanceColor?.version).toBeGreaterThan(before);
    expect(colorAt(mesh, 3)).toBe(hex("alert"));
    expect(colorAt(mesh, 9)).toBe(hex("alert"));
    expect(colorAt(mesh, 4)).toBe(hex("off"));
    screens.dispose();
  });

  it("모자란 배열·모르는 값은 off", () => {
    const screens = createMonitorScreens();
    const mesh = lightsOf(screens.group);
    screens.set(["error"]);
    expect(colorAt(mesh, 0)).toBe(hex("error"));
    const unknown = ["rainbow" as unknown as MonitorScreen];
    screens.set(unknown);
    DESKS.forEach((_, i) => expect(colorAt(mesh, i)).toBe(hex("off")));
    screens.dispose();
  });
});
