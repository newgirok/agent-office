/**
 * 팻말 글꼴 준비(`sign-fonts-ready.ts`) — Review Focus 2. 가짜 `FontLoader`로
 * resolve·reject·지연을 만든다.
 */

import { describe, expect, it, vi } from "vitest";
import { createSignFontsReady, type FontLoader } from "./sign-fonts-ready.ts";

/** `load`를 부를 때마다 만든 deferred를 모아 둔다 — 테스트가 직접 settle한다. */
function deferredLoader(): {
  loader: FontLoader;
  resolveAll: () => void;
  rejectAll: () => void;
} {
  const resolvers: (() => void)[] = [];
  const rejecters: ((reason: unknown) => void)[] = [];
  const loader: FontLoader = {
    load: () =>
      new Promise((resolve, reject) => {
        resolvers.push(() => resolve(undefined));
        rejecters.push(reject);
      }),
  };
  return {
    loader,
    resolveAll: () => resolvers.forEach((r) => r()),
    rejectAll: () => rejecters.forEach((r) => r(new Error("차단됨"))),
  };
}

/** 프라미스 체인이 몇 턴 돌 시간을 준다. */
async function tick(times = 3): Promise<void> {
  for (let i = 0; i < times; i += 1) await Promise.resolve();
}

describe("createSignFontsReady", () => {
  it("글꼴이 아직 준비되기 전엔 그리지 않는다", async () => {
    const { loader } = deferredLoader();
    const draw = vi.fn();
    const gate = createSignFontsReady(loader, draw);
    gate.setBoard("a");
    await tick();
    expect(draw).not.toHaveBeenCalled();
  });

  it("준비되면(resolve) 가장 최근 board로 한 번 그린다", async () => {
    const { loader, resolveAll } = deferredLoader();
    const draw = vi.fn();
    const gate = createSignFontsReady(loader, draw);
    gate.setBoard("a");
    gate.setBoard("b");
    gate.setBoard("c");
    resolveAll();
    await tick();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw).toHaveBeenCalledWith("c");
  });

  it("로드가 거부돼도(차단·손상) 준비됨으로 치고 그대로 그린다", async () => {
    const { loader, rejectAll } = deferredLoader();
    const draw = vi.fn();
    const gate = createSignFontsReady(loader, draw);
    gate.setBoard("fallback-board");
    rejectAll();
    await tick();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw).toHaveBeenCalledWith("fallback-board");
  });

  it("준비된 뒤엔 setBoard마다 즉시 그린다", async () => {
    const { loader, resolveAll } = deferredLoader();
    const draw = vi.fn();
    const gate = createSignFontsReady(loader, draw);
    resolveAll();
    await tick();
    gate.setBoard("x");
    gate.setBoard("y");
    expect(draw).toHaveBeenCalledTimes(2);
    expect(draw).toHaveBeenNthCalledWith(1, "x");
    expect(draw).toHaveBeenNthCalledWith(2, "y");
  });

  it("setBoard가 준비 전 한 번도 안 불리면 준비돼도 그리지 않는다", async () => {
    const { resolveAll } = deferredLoader();
    const draw = vi.fn();
    // loader 없이도(undefined) 동작 — 아래 테스트에서 확인.
    createSignFontsReady(undefined, draw);
    resolveAll();
    await tick();
    expect(draw).not.toHaveBeenCalled();
  });

  it("fonts가 undefined면(FontFaceSet 없는 환경) 곧바로 준비된 것으로 친다", async () => {
    const draw = vi.fn();
    const gate = createSignFontsReady(undefined, draw);
    gate.setBoard("solo");
    await tick();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw).toHaveBeenCalledWith("solo");
  });
});
