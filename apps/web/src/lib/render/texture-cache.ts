/**
 * 텍스처 캐시 — 안 보이는 모습은 놓고 상한을 둔다(설계 §3.8).
 *
 * `Map`의 삽입 순서를 그대로 "오래 안 쓴 순서"로 쓴다: `get`이 캐시에 있는
 * key를 다시 돌려줄 때는 지우고 다시 넣어 맨 뒤(가장 최근)로 올린다. 렌더러는
 * 트레이 앱이 하루 종일 켜져 있어도 캐릭터 모습이 계속 쌓이지 않도록 이 캐시를
 * 쓴다(값은 `Texture`, `dispose`는 `Texture.destroy(true)`).
 */

export interface TextureCache<T> {
  /** key가 있으면 그 값을 돌려주고(최근 사용으로 올림), 없으면 `make()`로 만들어 넣는다. */
  get(key: string, make: () => T): T;
  /** 살아 있는 key 밖의 항목을 `dispose`하고 캐시에서 지운다. */
  retain(liveKeys: ReadonlySet<string>): void;
  readonly size: number;
}

export function createTextureCache<T>(options: {
  max: number;
  dispose: (value: T) => void;
}): TextureCache<T> {
  const { max, dispose } = options;
  const cache = new Map<string, T>();

  return {
    get(key, make) {
      const existing = cache.get(key);
      if (existing !== undefined) {
        // 다시 넣어 맨 뒤(가장 최근 사용)로 올린다.
        cache.delete(key);
        cache.set(key, existing);
        return existing;
      }
      const value = make();
      cache.set(key, value);
      while (cache.size > max) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined) break;
        const oldestValue = cache.get(oldestKey) as T;
        cache.delete(oldestKey);
        dispose(oldestValue);
      }
      return value;
    },
    retain(liveKeys) {
      for (const [key, value] of cache) {
        if (!liveKeys.has(key)) {
          cache.delete(key);
          dispose(value);
        }
      }
    },
    get size() {
      return cache.size;
    },
  };
}
