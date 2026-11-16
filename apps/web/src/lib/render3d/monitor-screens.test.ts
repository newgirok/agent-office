/**
 * 모니터 화면 — three 객체만(WebGL 없음). 상태마다 재질 하나를 공유하고 바뀐 책상만 바꾼다.
 */

import { Color, type Material, Mesh, MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";
import { DESKS } from "../render/office-layout.ts";
import type { MonitorScreen } from "../render/sprites/office-sprites.ts";
import { createMonitorScreens, MONITOR_COLORS } from "./monitor-screens.ts";

function allOff(): MonitorScreen[] {
  return DESKS.map(() => "off");
}

/** 화면 Mesh마다 material 대입 횟수를 센다. */
function countSwaps(meshes: readonly Mesh[]): { readonly count: number } {
  const counter = { count: 0 };
  for (const mesh of meshes) {
    let current: Material | Material[] = mesh.material;
    Object.defineProperty(mesh, "material", {
      get: () => current,
      set: (next: Material | Material[]) => {
        counter.count += 1;
        current = next;
      },
    });
  }
  return counter;
}

function screenMeshes(group: { readonly children: readonly unknown[] }) {
  return group.children.filter((c): c is Mesh => c instanceof Mesh);
}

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
  it("책상마다 화면 하나, 처음은 모두 off — 빛·톤 매핑을 안 받는 재질", () => {
    const screens = createMonitorScreens();
    const meshes = screenMeshes(screens.group);
    expect(meshes).toHaveLength(DESKS.length);
    for (const mesh of meshes) {
      expect(mesh.material).toBeInstanceOf(MeshBasicMaterial);
      if (!(mesh.material instanceof MeshBasicMaterial)) continue;
      expect(mesh.material.toneMapped).toBe(false);
      expect(mesh.material.color.getHex()).toBe(
        new Color(MONITOR_COLORS.off).getHex(),
      );
    }
    screens.dispose();
  });

  it("같은 배열로 두 번 set → 두 번째는 material 교체 0", () => {
    const screens = createMonitorScreens();
    const next = allOff();
    next[3] = "alert";
    next[7] = "text";
    screens.set(next);
    const counter = countSwaps(screenMeshes(screens.group));
    screens.set([...next]);
    expect(counter.count).toBe(0);
    screens.dispose();
  });

  it("[3] alert → 3번 화면만 alert 색, 같은 상태는 재질을 공유", () => {
    const screens = createMonitorScreens();
    const counter = countSwaps(screenMeshes(screens.group));
    const next = allOff();
    next[3] = "alert";
    next[9] = "alert";
    screens.set(next);
    expect(counter.count).toBe(2);
    const meshes = screenMeshes(screens.group);
    const third = meshes[3]?.material;
    expect(third).toBeInstanceOf(MeshBasicMaterial);
    if (third instanceof MeshBasicMaterial) {
      expect(third.color.getHex()).toBe(
        new Color(MONITOR_COLORS.alert).getHex(),
      );
    }
    expect(meshes[9]?.material).toBe(third);
    expect(meshes[4]?.material).not.toBe(third);
    screens.dispose();
  });

  it("모자란 배열·모르는 값은 off", () => {
    const screens = createMonitorScreens();
    screens.set(["error"]);
    const unknown = ["rainbow" as unknown as MonitorScreen];
    screens.set(unknown);
    const offColor = new Color(MONITOR_COLORS.off).getHex();
    for (const mesh of screenMeshes(screens.group)) {
      const material = mesh.material;
      if (material instanceof MeshBasicMaterial) {
        expect(material.color.getHex()).toBe(offColor);
      }
    }
    screens.dispose();
  });
});
