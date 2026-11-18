/**
 * 책상 상태 불빛 — 책상마다 CRT 뒤 몸통 뒷면 바로 뒤에 평면 하나(8단계 — 노트북 뚜껑 뒷면
 * 대신). 사람은 카메라 쪽(동쪽)을 보고 앉아 CRT 화면이 사람 쪽(서쪽)을 보므로, 카메라에
 * 보이는 CRT 뒷면이 그 자리 캐릭터 상태를 보인다(`render/desk-screens.ts`가 고른 값 — 6단계
 * "카메라에서 보이는 면" 규칙 그대로). 불빛 24개는 `InstancedMesh` 하나(그리기 호출 1)이고
 * 상태색은 인스턴스 색 — 빛·톤 매핑을 안 받는 흰 재질에 곱해져 오버레이 상태색 그대로
 * 보인다. `set`은 바뀐 책상의 색만 쓰고, 바뀐 것이 없으면 색 버퍼를 다시 올리지 않는다.
 * 위치는 `office-props.ts`의 컴퓨터 배치(자리 + `COMPUTER_OFFSET`, 서쪽을 봄)와 같다.
 */

import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import { DESKS } from "../render/office-layout.ts";
import type { MonitorScreen } from "../render/frame-kinds.ts";
import { placementMatrix } from "./retro-build.ts";
import { COMPUTER_OFFSET, STATUS_LIGHT } from "./retro-desks.ts";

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

function isScreen(value: string): value is MonitorScreen {
  return Object.hasOwn(MONITOR_COLORS, value);
}

export function createMonitorScreens(): {
  readonly group: Group;
  set(screens: readonly MonitorScreen[]): void;
  dispose(): void;
} {
  const group = new Group();
  const geometry = new PlaneGeometry(...STATUS_LIGHT.size);
  const material = new MeshBasicMaterial({ toneMapped: false });
  const mesh = new InstancedMesh(geometry, material, DESKS.length);
  mesh.name = "monitor-screens";
  const colors = new Map(
    Object.entries(MONITOR_COLORS).map(([screen, hex]) => [
      screen,
      new Color(hex),
    ]),
  );
  // 평면 앞(+z)을 컴퓨터 뒤(−z 로컬)로 돌린다 — 컴퓨터가 서쪽을 보므로 불빛은 동쪽(카메라 쪽).
  const local = new Matrix4()
    .makeRotationY(Math.PI)
    .setPosition(...STATUS_LIGHT.at);
  const shown: MonitorScreen[] = [];
  DESKS.forEach((desk, i) => {
    const at = {
      x: desk.seat.x + COMPUTER_OFFSET.x,
      y: desk.seat.y + COMPUTER_OFFSET.y,
    };
    mesh.setMatrixAt(i, placementMatrix(at, "west").multiply(local));
    mesh.setColorAt(i, colors.get("off") ?? new Color());
    shown.push("off");
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  group.add(mesh);

  return {
    group,
    set(screens) {
      let changed = false;
      DESKS.forEach((_, i) => {
        const value = screens[i];
        const next = value !== undefined && isScreen(value) ? value : "off";
        if (shown[i] === next) return;
        shown[i] = next;
        mesh.setColorAt(i, colors.get(next) ?? new Color());
        changed = true;
      });
      if (changed && mesh.instanceColor !== null) {
        mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
