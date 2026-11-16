/**
 * 책상 모니터 화면 — 책상마다 모니터 모델의 화면 면 바로 앞에 평면 하나. 색이 그 자리
 * 캐릭터 상태를 보인다(`render/desk-screens.ts`가 고른 값). 상태마다 빛·톤 매핑을 안 받는
 * 재질 하나를 모든 화면이 같이 쓰고, `set`은 바뀐 책상의 material만 바꾼다.
 * 위치는 `office-props.ts`의 모니터 배치(자리 + `MONITOR_OFFSET`, 책상 위, 동쪽을 봄)와 같다.
 */

import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { DESKS } from "../render/office-layout.ts";
import type { MonitorScreen } from "../render/sprites/office-sprites.ts";
import { worldOf } from "../render/view-fit.ts";
import { DESK_TOP_HEIGHT, FURNITURE_SCALE } from "../render/world-heights.ts";
import { facingYaw, MONITOR_OFFSET } from "./office-props.ts";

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
 * Kenney `computer-screen`의 화면 면(GLB 단위, 모델 상자 가운데 기준) — 밝은 화면 면은
 * y 0.056~0.287, 뒤로 약 7.9°(z −0.036 → −0.068) 기울어 가운데가 상자 가운데(z −0.052)와
 * 같다. 평면은 그 면보다 0.004 앞, 같은 기울기로 덮는다.
 */
const SCREEN = {
  width: 0.36,
  height: 0.21,
  centerY: 0.1715,
  front: 0.004,
  tilt: Math.atan2(0.032, 0.231),
};

export function createMonitorScreens(): {
  readonly group: Group;
  set(screens: readonly MonitorScreen[]): void;
  dispose(): void;
} {
  const group = new Group();
  const geometry = new PlaneGeometry(
    SCREEN.width * FURNITURE_SCALE,
    SCREEN.height * FURNITURE_SCALE,
  );
  const materials = new Map<string, MeshBasicMaterial>(
    Object.entries(MONITOR_COLORS).map(([screen, color]) => [
      screen,
      new MeshBasicMaterial({ color, toneMapped: false }),
    ]),
  );
  const off = materials.get("off") ?? new MeshBasicMaterial();

  const yaw = facingYaw("east");
  const meshes = DESKS.map((desk) => {
    const center = worldOf({
      x: desk.seat.x + MONITOR_OFFSET.x,
      y: desk.seat.y + MONITOR_OFFSET.y,
    });
    const mesh = new Mesh(geometry, off);
    // 동쪽을 보게 돌리면 모델의 +z(앞)가 +x — 앞으로 민 거리가 x로 간다. 돌린 뒤 뒤로 젖힌다.
    mesh.position.set(
      center.x + SCREEN.front * FURNITURE_SCALE,
      DESK_TOP_HEIGHT + SCREEN.centerY * FURNITURE_SCALE,
      center.z,
    );
    mesh.rotation.set(-SCREEN.tilt, yaw, 0, "YXZ");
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
