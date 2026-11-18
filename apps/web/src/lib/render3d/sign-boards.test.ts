// @vitest-environment jsdom
/**
 * 명판·`+N` 카드·`+N팀` 판(`sign-boards.ts`) 보임·다시 그리기 — three 객체만(WebGL 없음).
 * 자리·색·크기 판정은 `sign-boards-place.test.ts`.
 */

import { Texture } from "three";
import { describe, expect, it, vi } from "vitest";
import {
  board,
  countingCanvas,
  recOf,
  setup,
  sign,
  textureOf,
} from "./sign-boards-test-kit.ts";

const AB = board([sign("a"), null, sign("b"), null]);

describe("createSignBoards — 보임·다시 그리기", () => {
  it("처음엔 명판 넷·카드 넷·+N팀 판 모두 안 보임", () => {
    const { zones, tabs, plaque } = setup();
    for (const z of [...zones, ...tabs]) expect(z?.visible).toBe(false);
    expect(plaque?.visible).toBe(false);
  });

  it("팀 있는 구역만 명판이 보이고(빈 구역은 판·카드 숨김), 보임이 바뀌면 true", () => {
    const { boards, zones, tabs, plaque } = setup();
    expect(boards.update(AB)).toBe(true);
    expect(zones.map((z) => z?.visible)).toEqual([true, false, true, false]);
    expect(tabs.map((t) => t?.visible)).toEqual([false, false, false, false]);
    expect(plaque?.visible).toBe(false);
  });

  it("같은 보드를 다시 주면 false — 다시 그리지 않는다", () => {
    const { make, ops } = countingCanvas();
    const { boards } = setup(make);
    boards.update(board([sign("a", { hidden: 2 }), null, sign("b"), null]));
    const before = [...ops.values()].map((r) => r.ops);
    expect(
      boards.update(board([sign("a", { hidden: 2 }), null, sign("b"), null])),
    ).toBe(false);
    expect([...ops.values()].map((r) => r.ops)).toEqual(before);
  });

  it("0번 이름만 바뀌면 0번 명판만 다시 그린다", () => {
    const { make, ops } = countingCanvas();
    const { boards, zones } = setup(make);
    boards.update(AB);
    const t0 = textureOf(zones[0], "nameplate-face");
    const t2 = textureOf(zones[2], "nameplate-face");
    const v0 = t0?.version ?? -1;
    const c0 = recOf(ops, t0)?.ops ?? 0;
    const c2 = recOf(ops, t2)?.ops;
    expect(c2).toBeDefined();
    expect(boards.update(board([sign("c"), null, sign("b"), null]))).toBe(
      false,
    );
    expect(t0?.version).toBe(v0 + 1);
    expect(recOf(ops, t0)?.ops).toBeGreaterThan(c0);
    expect(recOf(ops, t2)?.ops).toBe(c2);
  });

  it("+N 카드 — 숨은 멤버가 생기면 보이고 true(명판 글은 카드 자리를 비우려 다시 그림), 기다림만 바뀌면 카드만 다시 그리고, 0이면 숨김", () => {
    const { make, ops } = countingCanvas();
    const { boards, zones, tabs } = setup(make);
    boards.update(AB);
    const before = recOf(ops, textureOf(zones[0], "nameplate-face"))?.ops ?? 0;
    expect(
      boards.update(board([sign("a", { hidden: 2 }), null, sign("b"), null])),
    ).toBe(true);
    expect(tabs.map((t) => t?.visible)).toEqual([true, false, false, false]);
    const name = recOf(ops, textureOf(zones[0], "nameplate-face"))?.ops;
    expect(name).toBeGreaterThan(before);
    const tab = textureOf(tabs[0], "tab-face");
    const version = tab?.version ?? -1;
    expect(
      boards.update(
        board([
          sign("a", { hidden: 2, hiddenWaiting: true }),
          null,
          sign("b"),
          null,
        ]),
      ),
    ).toBe(false);
    expect(tab?.version).toBe(version + 1);
    expect(recOf(ops, textureOf(zones[0], "nameplate-face"))?.ops).toBe(name);
    expect(boards.update(AB)).toBe(true);
    expect(tabs[0]?.visible).toBe(false);
  });

  it("invalidate 뒤 같은 보드 — 보이는 면만 다시 그리고, 보임은 그대로", () => {
    const { make, ops } = countingCanvas();
    const { boards, zones, plaque } = setup(make);
    const withPlaque = board(AB.zones, 2);
    boards.update(withPlaque);
    const t0 = textureOf(zones[0], "nameplate-face");
    const t1 = textureOf(zones[1], "nameplate-face");
    const tp = textureOf(plaque, "plaque-face");
    const [v0, v1, vp] = [t0?.version ?? -1, t1?.version, tp?.version ?? -1];
    const c1 = recOf(ops, t1)?.ops;

    boards.invalidate();
    expect(boards.update(withPlaque)).toBe(false);
    expect(t0?.version).toBe(v0 + 1);
    expect(tp?.version).toBe(vp + 1);
    expect(t1?.version).toBe(v1); // 빈 구역(숨은 판)은 그리지 않는다
    expect(recOf(ops, t1)?.ops).toBe(c1);
    expect(zones.map((z) => z?.visible)).toEqual([true, false, true, false]);
    expect(plaque?.visible).toBe(true);
    expect(boards.update(withPlaque)).toBe(false);
    expect(t0?.version).toBe(v0 + 1);
  });

  it("숨은 팀이 생기면 +N팀 판이 보이고 true, 같은 수를 또 주면 다시 그리지 않는다", () => {
    const { make, ops } = countingCanvas();
    const { boards, plaque } = setup(make);
    boards.update(AB);
    expect(boards.update(board(AB.zones, 2))).toBe(true);
    expect(plaque?.visible).toBe(true);
    const texture = textureOf(plaque, "plaque-face");
    const before = recOf(ops, texture)?.ops;
    expect(boards.update(board(AB.zones, 2))).toBe(false);
    expect(recOf(ops, texture)?.ops).toBe(before);
    expect(boards.update(board(AB.zones, 2, true))).toBe(false);
    expect(recOf(ops, texture)?.ops).toBeGreaterThan(before ?? 0);
  });

  it("캔버스를 못 만들어도 던지지 않고 보임 규칙은 그대로", () => {
    const { boards, zones, plaque } = setup(() => null);
    expect(boards.update(board(AB.zones, 1))).toBe(true);
    expect(zones.map((z) => z?.visible)).toEqual([true, false, true, false]);
    expect(plaque?.visible).toBe(true);
    expect(textureOf(zones[0], "nameplate-face")).toBeNull();
  });

  it("dispose — 텍스처 아홉(명판 4·카드 4·+N팀 1)을 모두 놓는다", () => {
    const spy = vi.spyOn(Texture.prototype, "dispose");
    const { boards } = setup();
    boards.dispose();
    expect(spy).toHaveBeenCalledTimes(9);
    spy.mockRestore();
  });
});
