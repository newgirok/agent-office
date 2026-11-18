/**
 * 역할 모자 모양(8단계 설계 §4) — 코드 도형 조각을 정점 색으로 칠해 모자 하나당 geometry
 * 하나로 합친다(그래서 모자 모양마다 그리기 호출 1). 단위는 **머리 폭 = 1**, 원점은 머리
 * 상자 윗면 가운데(돋보기만 오른손 끝), 앞은 +z(모델 앞면). 머리는 대략 폭 1·높이 0.72·
 * 깊이 0.75(Kenney Mini Characters). 색은 팀·상태에만 쓰는 규칙이라 모자는 무채색·재질
 * 톤(가죽·카키·놋쇠·유리)만 — 실루엣으로 갈린다(`role-hats.test.ts`가 색 거리를 검사).
 */

import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type HatKind =
  | "headphones"
  | "guard-cap"
  | "explorer-hat"
  | "hard-hat"
  | "beret"
  | "magnifier";

/** 무채색·재질 톤. */
const C = {
  charcoal: "#2b2b2d",
  graphite: "#4a4a4d",
  capNavyBlack: "#26282c",
  visor: "#141416",
  brass: "#a08a5a",
  khaki: "#b9a57a",
  leather: "#5e5240",
  helmetWhite: "#f4f3ee",
  felt: "#3b3734",
  wood: "#4a3d33",
  glass: "#eef3f4",
} as const;

export const HAT_COLORS: Readonly<Record<HatKind, readonly string[]>> = {
  headphones: [C.charcoal, C.graphite],
  "guard-cap": [C.capNavyBlack, C.visor, C.brass],
  "explorer-hat": [C.khaki, C.leather],
  "hard-hat": [C.helmetWhite],
  beret: [C.felt],
  magnifier: [C.wood, C.charcoal, C.glass],
};

/** 모자가 붙는 뼈 — 돋보기만 오른팔. 앉으면 동쪽(`SEATED_FACING`)을 봐 오른팔이 카메라
 * (남동) 쪽이다(모델 앞 +z, 왼팔 `arm-left`가 +x). */
export const HAT_BONE: Readonly<Record<HatKind, string>> = {
  headphones: "head",
  "guard-cap": "head",
  "explorer-hat": "head",
  "hard-hat": "head",
  beret: "head",
  magnifier: "arm-right",
};

type Vec = readonly [number, number, number];

/** 조각 하나 — 회전(x→z 순 오일러) 뒤 옮기고, 정점 색을 한 색으로 칠한다. */
function part(
  geometry: BufferGeometry,
  hex: string,
  at: Vec,
  rotate: Vec = [0, 0, 0],
): BufferGeometry {
  const [rx, ry, rz] = rotate;
  geometry
    .rotateX(rx)
    .rotateY(ry)
    .rotateZ(rz)
    .translate(...at);
  const color = new Color(hex);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** 반구(위쪽) — y로 눌러 납작하게. */
function dome(radius: number, squash: number): BufferGeometry {
  const half = new SphereGeometry(
    radius,
    16,
    8,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  return half.scale(1, squash, 1);
}

const HALF_TURN = Math.PI / 2;

function partsOf(kind: HatKind): BufferGeometry[] {
  switch (kind) {
    case "headphones": // 머리 위 둥근 띠 + 양 귀 큰 덮개(옆으로 튀어나온 실루엣)
      return [
        part(
          new TorusGeometry(0.56, 0.055, 6, 18, Math.PI),
          C.charcoal,
          [0, -0.52, 0],
        ),
        ...[-1, 1].map((s) =>
          part(
            new CylinderGeometry(0.21, 0.21, 0.16, 16),
            C.graphite,
            [s * 0.6, -0.5, 0.02],
            [0, 0, HALF_TURN],
          ),
        ),
      ];
    case "guard-cap": // 납작하고 넓은 윗면 + 앞 챙 + 놋쇠 휘장
      return [
        part(
          new CylinderGeometry(0.47, 0.47, 0.16, 20),
          C.capNavyBlack,
          [0, 0.02, 0],
        ),
        part(
          new CylinderGeometry(0.6, 0.5, 0.12, 20),
          C.capNavyBlack,
          [0, 0.16, 0.04],
        ),
        part(
          new BoxGeometry(0.64, 0.04, 0.3),
          C.visor,
          [0, -0.03, 0.5],
          [0.25, 0, 0],
        ),
        part(new BoxGeometry(0.14, 0.11, 0.03), C.brass, [0, 0.05, 0.48]),
      ];
    case "explorer-hat": // 둥근 정수리 + 사방으로 넓은 챙(탐험 헬멧)
      return [
        part(dome(0.52, 0.85), C.khaki, [0, -0.12, 0]),
        part(
          new CylinderGeometry(0.85, 0.85, 0.035, 24),
          C.khaki,
          [0, -0.1, 0],
        ),
        part(
          new CylinderGeometry(0.53, 0.53, 0.09, 20),
          C.leather,
          [0, -0.04, 0],
        ),
      ];
    case "hard-hat": // 높은 둥근 정수리 + 앞 챙 + 가운데 등줄
      return [
        part(dome(0.56, 0.8), C.helmetWhite, [0, -0.14, 0]),
        part(
          new CylinderGeometry(0.62, 0.62, 0.035, 20),
          C.helmetWhite,
          [0, -0.13, 0],
        ),
        part(
          new CylinderGeometry(
            0.8,
            0.8,
            0.035,
            16,
            1,
            false,
            -HALF_TURN,
            Math.PI,
          ),
          C.helmetWhite,
          [0, -0.135, 0.02],
        ),
        part(
          new TorusGeometry(0.56, 0.05, 6, 16, Math.PI).scale(1, 0.8, 1),
          C.helmetWhite,
          [0, -0.14, 0],
          [0, HALF_TURN, 0],
        ),
      ];
    case "beret": // 한쪽(왼쪽)으로 비스듬히 넘친 납작한 판 + 꼭지
      return [
        part(
          new SphereGeometry(0.58, 18, 8).scale(1, 0.2, 1),
          C.felt,
          [-0.14, 0.06, -0.02],
          [0, 0, 0.3],
        ),
        part(
          new CylinderGeometry(0.035, 0.035, 0.1, 6),
          C.felt,
          [-0.12, 0.2, -0.02],
          [0, 0, 0.3],
        ),
      ];
    // 손잡이(손 끝에서 바인드 포즈의 +y·뒤로) + 테 + 유리(렌즈 면은 팔 방향 x). 앉아
    // 타이핑(팔이 앞)하면 렌즈가 얼굴 옆(카메라 쪽)에 서서 머리 실루엣 밖으로 둥글게 나오고,
    // 서서 팔을 내리면 옆으로 비스듬히 뻗는다(검정 채움 비교 `shots-T4/silhouette-*`).
    case "magnifier":
      return [
        part(
          new CylinderGeometry(0.06, 0.06, 0.5, 8),
          C.wood,
          [-0.04, 0.2, -0.18],
          [-0.75, 0, 0],
        ),
        part(
          new TorusGeometry(0.24, 0.05, 8, 24),
          C.charcoal,
          [-0.04, 0.56, -0.46],
          [0, HALF_TURN, 0],
        ),
        part(
          new CylinderGeometry(0.22, 0.22, 0.03, 24),
          C.glass,
          [-0.04, 0.56, -0.46],
          [0, 0, HALF_TURN],
        ),
      ];
  }
}

/** 모자 하나의 geometry(정점 색 포함) — 부르는 쪽이 놓는다. */
export function hatGeometry(kind: HatKind): BufferGeometry {
  const parts = partsOf(kind);
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  if (merged === null) throw new Error(`모자 기하를 못 합침: ${kind}`);
  return merged;
}
