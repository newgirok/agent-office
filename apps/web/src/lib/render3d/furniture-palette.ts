/**
 * Kenney 가구 다시 칠하기(8단계 설계 §3) — 남기는 Kenney 모델의 재질 색을 90년대 사무실
 * 팔레트로 바꾼다. 키는 Kenney 재질 이름(`wood`·`carpet`·`_defaultMat` …). 모델별 표가
 * 재질 이름 표보다 먼저고, 둘 다 없으면 원래 색(유리·식물·흰 쿠션 등). three를 모른다.
 */

import type { FurnitureModel } from "./asset-manifest.ts";

/** 재질 이름 → 색 — 라미네이트 나무, 덜 파란 금속, 그레이지 깔개, 벽 단면과 같은 벽. */
export const REPAINT_BY_MATERIAL: Readonly<Record<string, string>> = {
  wood: "#b39b78",
  woodDark: "#8a7358",
  metal: "#a9aba6",
  metalMedium: "#6b6d6b",
  metalDark: "#45474a",
  carpet: "#7d7468", // 회의실·휴게·문 앞 깔개 — 방 카펫(#9b9388)보다 어두운 그레이지
  carpetDarker: "#665e54",
  _defaultMat: "#c6c2b4", // Kenney 흰 벽 안쪽 면 → 벽 단면 색(`room-walls.ts`)
};

const BOX = { wood: "#b98b5a", woodDark: "#9a7046" } as const;

/** 모델별 — 의자는 진회색, 소파는 갈색, 골판지 상자는 설계 팔레트 `#B98B5A`. */
export const REPAINT_BY_MODEL: Readonly<
  Partial<Record<FurnitureModel, Readonly<Record<string, string>>>>
> = {
  "chair-desk": { carpet: "#4b4b4e", metalMedium: "#38383a" },
  "chair-cushion": { carpet: "#55555a" },
  "lounge-sofa": { carpet: "#7a5a46", wood: "#6e5844" },
  "cardboard-box-closed": BOX,
  "cardboard-box-open": BOX,
};

/** 다시 칠할 색(sRGB hex) — 없으면 null(원래 색 그대로). */
export function repaintOf(
  model: FurnitureModel,
  materialName: string,
): string | null {
  const own = REPAINT_BY_MODEL[model];
  if (own !== undefined && Object.hasOwn(own, materialName)) {
    return own[materialName] ?? null;
  }
  return Object.hasOwn(REPAINT_BY_MATERIAL, materialName)
    ? (REPAINT_BY_MATERIAL[materialName] ?? null)
    : null;
}
