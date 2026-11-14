import { describe, expect, it } from "vitest";
import { BASE_PALETTE } from "../palette.ts";
import { validateSprite } from "../sprite.ts";
import { ICON_SPRITES } from "./icons.ts";
import type { RoleIcon } from "./role-icons.ts";
import { ROLE_ICON_SPRITES } from "./role-icons.ts";

const ROLES: readonly RoleIcon[] = [
  "crown",
  "hammer",
  "glasses",
  "shield",
  "compass",
  "set-square",
  "book",
  "ring",
];

const FORBIDDEN_CHARS = ["J", "R", "G", "V"];

describe("ROLE_ICON_SPRITES", () => {
  it("역할 아이콘 8종이 모두 있고 7×7이며 형식 검사를 통과한다", () => {
    expect(Object.keys(ROLE_ICON_SPRITES).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) {
      const sprite = ROLE_ICON_SPRITES[role];
      expect(validateSprite(role, sprite, BASE_PALETTE)).toEqual([]);
      expect([sprite.width, sprite.height]).toEqual([7, 7]);
    }
  });

  it("8개 그림이 서로 다르다", () => {
    const keys = new Set(
      ROLES.map((role) => ROLE_ICON_SPRITES[role].rows.join("\n")),
    );
    expect(keys.size).toBe(ROLES.length);
  });

  it("상태색(J·R·G·V)을 쓰지 않는다", () => {
    for (const role of ROLES) {
      const body = ROLE_ICON_SPRITES[role].rows.join("");
      for (const char of FORBIDDEN_CHARS) {
        expect(body).not.toContain(char);
      }
    }
  });

  it("ICON_SPRITES의 어느 그림과도 rows가 같지 않다", () => {
    const iconRows = new Set(
      Object.values(ICON_SPRITES).map((sprite) => sprite.rows.join("\n")),
    );
    for (const role of ROLES) {
      expect(iconRows.has(ROLE_ICON_SPRITES[role].rows.join("\n"))).toBe(false);
    }
  });
});
