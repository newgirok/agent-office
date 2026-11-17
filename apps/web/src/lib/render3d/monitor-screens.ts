/**
 * 책상 상태 불빛 — 책상마다 노트북 뚜껑 뒷면 바로 뒤에 평면 하나. 사람은 카메라 쪽(동쪽)을 보고
 * 앉아 화면이 사람 쪽(서쪽)을 보므로, 카메라에 보이는 뚜껑 뒷면이 그 자리 캐릭터 상태를 보인다
 * (`render/desk-screens.ts`가 고른 값). 상태마다 빛·톤 매핑을 안 받는 재질 하나를 모든 불빛이
 * 같이 쓰고, `set`은 바뀐 책상의 material만 바꾼다.
 * 위치는 `office-props.ts`의 노트북 배치(자리 + `MONITOR_OFFSET`, 책상 위, `LAPTOP_SCALE`)와 같다.
 */

import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { DESKS } from "../render/office-layout.ts";
import type { MonitorScreen } from "../render/frame-kinds.ts";
import { worldOf } from "../render/view-fit.ts";
import { DESK_TOP_HEIGHT } from "../render/world-heights.ts";
import { facingYaw, LAPTOP_SCALE, MONITOR_OFFSET } from "./office-props.ts";

/** 기다림·막힘·끝남은 오버레이 상태색 그대로. */
export const MONITOR_COLORS: Readonly<Record<MonitorScreen, string>> = {
  off: "#1d2733", // 어두운 남색
  on: "#2f8f87", // 틸
  text: "#7fd1c7", // 밝은 틸 — 코드 줄
  progress: "#4a7fd6", // 파랑 — 실행
  check: "#4e7447",
  alert: "#ffd23f",
  error: "#c2413a",
};

/**
 * Kenney `laptop` 뚜껑 뒷면(GLB 노드 배율 0.44를 곱한 단위, 모델 상자 가운데 기준) — 뒷면은
 * (y 0, z −0.170) → (y 0.148, z −0.236)으로 뒤로 약 24° 누웠고 가운데가 y 0.074·z −0.083.
 * 평면은 그 면보다 0.004 뒤, 같은 기울기로 뒷면 대부분을 덮는다.
 */
const LID_BACK = {
  width: 0.22,
  height: 0.13,
  centerY: 0.074,
  back: 0.083 + 0.004,
  tilt: Math.atan2(0.15, 0.337),
};

export function createMonitorScreens(): {
  readonly group: Group;
  set(screens: readonly MonitorScreen[]): void;
  dispose(): void;
} {
  const group = new Group();
  const geometry = new PlaneGeometry(
    LID_BACK.width * LAPTOP_SCALE,
    LID_BACK.height * LAPTOP_SCALE,
  );
  const materials = new Map<string, MeshBasicMaterial>(
    Object.entries(MONITOR_COLORS).map(([screen, color]) => [
      screen,
      new MeshBasicMaterial({ color, toneMapped: false }),
    ]),
  );
  const off = materials.get("off") ?? new MeshBasicMaterial();

  // 노트북은 서쪽(사람)을 보므로 뚜껑 뒷면은 동쪽(카메라 쪽)을 본다.
  const yaw = facingYaw("east");
  const meshes = DESKS.map((desk) => {
    const center = worldOf({
      x: desk.seat.x + MONITOR_OFFSET.x,
      y: desk.seat.y + MONITOR_OFFSET.y,
    });
    const mesh = new Mesh(geometry, off);
    // 평면 앞(+z)이 동쪽(+x) — 뒷면까지 거리가 x로 간다. 돌린 뒤 뒷면처럼 아래로 숙인다.
    mesh.position.set(
      center.x + LID_BACK.back * LAPTOP_SCALE,
      DESK_TOP_HEIGHT + LID_BACK.centerY * LAPTOP_SCALE,
      center.z,
    );
    mesh.rotation.set(LID_BACK.tilt, yaw, 0, "YXZ");
    group.add(mesh);
    return mesh;
  });

  return {
    group,
    set(screens) {
      meshes.forEach((mesh, i) => {
        const screen = screens[i];
        const next =
          (screen === undefined ? undefined : materials.get(screen)) ?? off;
        if (mesh.material !== next) mesh.material = next;
      });
    },
    dispose() {
      geometry.dispose();
      for (const material of materials.values()) material.dispose();
      group.clear();
    },
  };
}
