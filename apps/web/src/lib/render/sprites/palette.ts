/**
 * 모든 그림이 같이 쓰는 기본 팔레트(약 26색) — 설계 §3.2.
 *
 * 외곽선은 진갈색 한 색(`O`). 캐릭터 슬롯 글자(`CHARACTER_SLOTS`)는 캐릭터마다
 * 머리색·옷색·피부색을 바꿔 구분할 때 팔레트 치환으로 쓰며, 여기 기본값을 둔다.
 */

import type { Palette } from "./sprite.ts";

export const BASE_PALETTE: Palette = {
  O: "#2b1d1a", // 외곽선(진갈색)
  W: "#6e4129", // 나무(어둡게)
  w: "#9c6337", // 나무
  L: "#c98e57", // 나무(밝게)
  F: "#b8824f", // 바닥 이음매(L보다 한 단계 어둡게 — 대비 낮은 널빤지)
  B: "#e6c590", // 자작나무
  C: "#f1e4c8", // 크림
  P: "#fbf6ea", // 종이
  D: "#d9c29b", // 모래
  Y: "#8fc6d8", // 하늘
  T: "#a8a39c", // 돌
  Z: "#5f6273", // 슬레이트
  X: "#3a3745", // 차콜
  E: "#4b9a90", // 틸
  M: "#a6d9c4", // 민트
  G: "#86a56c", // 세이지
  V: "#4e7447", // 숲
  R: "#b35a36", // 러스트
  c: "#e3825f", // 코랄
  A: "#ec9a3c", // 주황
  N: "#46618f", // 네이비
  H: "#3b2a1f", // 머리(기본)
  h: "#241a13", // 머리 음영(기본)
  S: "#5b7fa6", // 셔츠(기본)
  s: "#3f5a7d", // 셔츠 음영(기본)
  K: "#f3cba3", // 피부(기본)
  k: "#c48a62", // 피부 음영(기본)
};

export const CHARACTER_SLOTS = {
  hair: "H",
  hairShade: "h",
  shirt: "S",
  shirtShade: "s",
  skin: "K",
  skinShade: "k",
} as const;
