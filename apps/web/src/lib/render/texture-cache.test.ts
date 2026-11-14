import { describe, expect, it, vi } from "vitest";
import { createTextureCache } from "./texture-cache.ts";

describe("createTextureCache", () => {
  it("같은 key로 두 번 get → make는 한 번만 불린다", () => {
    const make = vi.fn(() => "texture-a");
    const cache = createTextureCache<string>({ max: 10, dispose: vi.fn() });

    expect(cache.get("a", make)).toBe("texture-a");
    expect(cache.get("a", make)).toBe("texture-a");

    expect(make).toHaveBeenCalledTimes(1);
  });

  it("retain — 살아 있는 key 밖은 dispose되고 캐시에서 빠진다", () => {
    const dispose = vi.fn();
    const cache = createTextureCache<string>({ max: 10, dispose });
    cache.get("a", () => "texture-a");
    cache.get("b", () => "texture-b");

    cache.retain(new Set(["a"]));

    expect(dispose).toHaveBeenCalledExactlyOnceWith("texture-b");
    expect(cache.size).toBe(1);
  });

  it("retain — 살아 있는 key는 그대로 남는다", () => {
    const dispose = vi.fn();
    const cache = createTextureCache<string>({ max: 10, dispose });
    cache.get("a", () => "texture-a");

    cache.retain(new Set(["a"]));

    expect(dispose).not.toHaveBeenCalled();
    expect(cache.size).toBe(1);
  });

  it("max를 넘기면 가장 오래 안 쓴 것부터 dispose된다", () => {
    const dispose = vi.fn();
    const cache = createTextureCache<string>({ max: 2, dispose });

    cache.get("a", () => "texture-a");
    cache.get("b", () => "texture-b");
    cache.get("c", () => "texture-c");

    expect(dispose).toHaveBeenCalledExactlyOnceWith("texture-a");
    expect(cache.size).toBe(2);
  });

  it("get으로 다시 쓰면 최근 사용으로 치고, 그보다 오래된 것이 나간다", () => {
    const dispose = vi.fn();
    const cache = createTextureCache<string>({ max: 2, dispose });

    cache.get("a", () => "texture-a");
    cache.get("b", () => "texture-b");
    cache.get("a", () => "texture-a-again"); // 캐시 적중 — a가 최근 사용으로 올라간다
    cache.get("c", () => "texture-c");

    expect(dispose).toHaveBeenCalledExactlyOnceWith("texture-b");
    expect(cache.size).toBe(2);
  });
});
