/**
 * 캐릭터 묶음 — 보이는 프레임만 3D 객체를 두고, 같은 프레임이 반복되면 새로 만들지
 * 않는다(Review Focus 3). 가짜 `make`가 만든 수·`apply`·`dispose` 수를 센다.
 */

import { Group, Object3D } from "three";
import { describe, expect, it } from "vitest";
import type { CharacterFrame } from "../render/director.ts";
import { createCharacterPool } from "./character-pool.ts";
import { type CharacterView, createCharacterView } from "./character-view.ts";
import { createHatRack } from "./role-hats.ts";
import { isInstanced, kenneyLikeModel } from "./role-hats-test-kit.ts";

function frame(key: string, visible = true): CharacterFrame {
  return {
    key,
    x: 100,
    y: 90,
    pose: "sit-type",
    icon: null,
    iconLift: 0,
    look: 1,
    deskId: null,
    zone: null,
    monitor: null,
    bubble: "",
    status: "working",
    label: "",
    folder: "app",
    visible,
    roleIcon: "ring",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
  };
}

function counting() {
  const counts = { make: 0, apply: 0, dispose: 0 };
  const make = (): CharacterView => {
    counts.make += 1;
    return {
      object: new Object3D(),
      apply: () => {
        counts.apply += 1;
      },
      dispose: () => {
        counts.dispose += 1;
      },
    };
  };
  return { counts, make };
}

/** 보이는 24 + 숨은 팀 40. */
const SHOWN = Array.from({ length: 24 }, (_, i) => frame(`s${i}:main`));
const HIDDEN = Array.from({ length: 40 }, (_, i) => frame(`h${i}:main`, false));

describe("createCharacterPool", () => {
  it("보이는 프레임만 만들고, 같은 프레임이 다시 오면 만들지 않고 apply만", () => {
    const parent = new Group();
    const { counts, make } = counting();
    const pool = createCharacterPool(parent, make);
    pool.sync([...SHOWN, ...HIDDEN], 0.033);
    expect(pool.size).toBe(24);
    expect(counts.make).toBe(24);
    expect(parent.children).toHaveLength(24);
    pool.sync([...SHOWN, ...HIDDEN], 0.033);
    expect(counts.make).toBe(24);
    expect(counts.apply).toBe(48);
    expect(parent.children).toHaveLength(pool.size);
  });

  it("key가 빠지면 parent에서 빼고 dispose, 안 보이게 되어도 빠진다", () => {
    const parent = new Group();
    const { counts, make } = counting();
    const pool = createCharacterPool(parent, make);
    pool.sync(SHOWN, 0);
    pool.sync(SHOWN.slice(1), 0);
    expect(counts.dispose).toBe(1);
    expect(pool.size).toBe(23);
    expect(parent.children).toHaveLength(23);
    pool.sync([frame("s1:main", false), ...SHOWN.slice(2)], 0);
    expect(counts.dispose).toBe(2);
    expect(pool.size).toBe(22);
    expect(parent.children).toHaveLength(pool.size);
  });

  it("같은 key라도 역할(roleIcon)이 바뀌면 view를 새로 만든다(옛 view는 빼고 놓음)", () => {
    const parent = new Group();
    const { counts, make } = counting();
    const pool = createCharacterPool(parent, make);
    pool.sync([frame("a")], 0);
    pool.sync([{ ...frame("a"), roleIcon: "hammer" }], 0);
    expect(counts.make).toBe(2);
    expect(counts.dispose).toBe(1);
    expect(pool.size).toBe(1);
    expect(parent.children).toHaveLength(1);
    pool.sync([{ ...frame("a"), roleIcon: "hammer" }], 0);
    expect(counts.make).toBe(2); // 같은 역할이면 다시 안 만든다
  });

  it("dispose는 남은 view를 모두 빼고 놓는다", () => {
    const parent = new Group();
    const { counts, make } = counting();
    const pool = createCharacterPool(parent, make);
    pool.sync(SHOWN, 0);
    pool.dispose();
    expect(counts.dispose).toBe(24);
    expect(pool.size).toBe(0);
    expect(parent.children).toHaveLength(0);
  });
});

describe("createCharacterPool — 역할 모자", () => {
  it("캐릭터가 풀에서 빠지면 그 모자도 떨어지고, 다시 들어오면 새로 쓴다", () => {
    const parent = new Group();
    const hats = createHatRack();
    const pool = createCharacterPool(parent, (f) =>
      createCharacterView({ model: kenneyLikeModel(), recolor: {} }, [], {
        reducedMotion: false,
        seed: f.look,
        role: f.roleIcon,
        hats,
      }),
    );
    const worn = () => {
      hats.sync();
      return hats.group.children
        .filter(isInstanced)
        .reduce((sum, m) => sum + m.count, 0);
    };
    const dev = (key: string, visible = true) => ({
      ...frame(key, visible),
      roleIcon: "hammer" as const,
    });
    pool.sync([dev("a"), dev("b"), frame("c")], 0.1);
    expect(worn()).toBe(2); // c는 표 밖(ring) — 모자 없음
    pool.sync([dev("a"), frame("c")], 0.1);
    expect(worn()).toBe(1);
    pool.sync([dev("a", false), frame("c")], 0.1);
    expect(worn()).toBe(0);
    pool.sync([dev("a"), dev("b")], 0.1);
    expect(worn()).toBe(2);
    pool.dispose();
    expect(worn()).toBe(0);
    hats.dispose();
  });

  it("역할이 나중에 정해지면(표 밖 → 개발자) 모자도 바뀐다 — 최종 리뷰 M2", () => {
    const parent = new Group();
    const hats = createHatRack();
    const pool = createCharacterPool(parent, (f) =>
      createCharacterView({ model: kenneyLikeModel(), recolor: {} }, [], {
        reducedMotion: false,
        seed: f.look,
        role: f.roleIcon,
        hats,
      }),
    );
    const worn = (name: string) => {
      hats.sync();
      return hats.group.children
        .filter(isInstanced)
        .filter((m) => m.name === name)
        .reduce((sum, m) => sum + m.count, 0);
    };
    pool.sync([frame("a")], 0.1); // agentType 없음 — 표 밖(ring)
    expect(worn("hat-headphones")).toBe(0);
    pool.sync([{ ...frame("a"), roleIcon: "hammer" }], 0.1);
    expect(worn("hat-headphones")).toBe(1);
    pool.sync([{ ...frame("a"), roleIcon: "shield" }], 0.1);
    expect(worn("hat-headphones")).toBe(0);
    expect(worn("hat-guard-cap")).toBe(1);
    pool.dispose();
    hats.dispose();
  });
});
