/**
 * 아이콘 그림 규칙 — `iconSvg`는 색 표에 없는 글자를 조용히 건너뛰므로 여기서 지킨다.
 * (4단계 `role-icons.test.ts`가 지키던 규칙을 DOM SVG 그림 데이터에 맞게 옮김.)
 */

import { describe, expect, it } from "vitest";
import type { IconArt } from "./head-icon-art.ts";
import { HEAD_ICON_ART } from "./head-icon-art.ts";
import { ROLE_ICON_ART } from "./role-icon-art.ts";

/** 빈 칸 글자 — `iconSvg`가 칸을 그리지 않는다. */
const EMPTY = ".";
/** 오버레이 CSS 상태색(기다림·막힘·끝남) — 역할 아이콘은 쓰지 않는다. */
const STATUS_COLORS = ["#ffd23f", "#c2413a", "#4e7447"];
/** 상태색 글자(4단계 팔레트의 J·R·G·V) — 역할 아이콘은 쓰지 않는다. */
const STATUS_LETTERS = ["J", "R", "G", "V"];

const ALL_ART: readonly (readonly [string, IconArt])[] = [
  ...Object.entries(HEAD_ICON_ART),
  ...Object.entries(ROLE_ICON_ART),
];
const ROLE_ENTRIES = Object.entries(ROLE_ICON_ART);

const body = (art: IconArt): string => art.rows.join("\n");

describe("아이콘 그림 — 머리 위 6종·역할 8종", () => {
  it.each(ALL_ART)("%s: 쓴 글자(빈 칸 제외)가 모두 colors에 있다", (_, art) => {
    const letters = new Set(art.rows.join("").replaceAll(EMPTY, ""));
    for (const letter of letters) {
      expect(art.colors[letter], letter).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(ALL_ART)("%s: 모든 줄의 길이가 같다", (_, art) => {
    const widths = new Set(art.rows.map((row) => row.length));
    expect(widths.size).toBe(1);
  });

  it("역할 아이콘 8종이 모두 7×7이다", () => {
    expect(ROLE_ENTRIES).toHaveLength(8);
    for (const [, art] of ROLE_ENTRIES) {
      expect(art.rows).toHaveLength(7);
      expect(art.rows[0]).toHaveLength(7);
    }
  });

  it("역할 아이콘 8종의 그림이 서로 다르다", () => {
    const bodies = new Set(ROLE_ENTRIES.map(([, art]) => body(art)));
    expect(bodies.size).toBe(ROLE_ENTRIES.length);
  });

  it("역할 아이콘은 상태색과 상태색 글자를 쓰지 않는다", () => {
    for (const [role, art] of ROLE_ENTRIES) {
      for (const color of Object.values(art.colors)) {
        expect(STATUS_COLORS, role).not.toContain(color.toLowerCase());
      }
      for (const letter of STATUS_LETTERS) {
        expect(art.rows.join(""), role).not.toContain(letter);
      }
    }
  });

  it("역할 아이콘은 머리 위 아이콘 어느 그림과도 같지 않다", () => {
    const headBodies = new Set(Object.values(HEAD_ICON_ART).map(body));
    for (const [role, art] of ROLE_ENTRIES) {
      expect(headBodies.has(body(art)), role).toBe(false);
    }
  });
});
