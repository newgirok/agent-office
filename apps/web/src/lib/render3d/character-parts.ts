/**
 * 캐릭터 발밑 블롭 그림자 — `character-view.ts`에서 나눔(250줄 제한). 그림자 맵은 정적이라
 * 캐릭터는 그림자를 드리우지 않고 발밑에 방사형 원판을 깐다. 판·재질·텍스처는 모든 캐릭터가
 * 같이 쓴다. 텍스처는 캔버스 대신 `DataTexture`(같은 방사형, DOM 없는 node 테스트에서도 돈다).
 */

import {
  DataTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";

/** 발밑 블롭 — 반지름(월드), 텍스처 한 변, 가운데 진하기. */
const BLOB = { radius: 0.55, texels: 64, alpha: 0.4 } as const;

/** 블롭이 놓이는 바닥 위 높이(월드). */
export const BLOB_Y = 0.01;

/** 모든 캐릭터가 같이 쓰는 블롭 판·재질 — 처음 쓸 때 한 번 만든다. */
let blobParts: readonly [PlaneGeometry, MeshBasicMaterial] | null = null;

export function blobMesh(): Mesh {
  if (blobParts === null) {
    const n = BLOB.texels;
    const data = new Uint8Array(n * n * 4); // 검정 + 가운데서 바깥으로 옅어지는 알파
    for (let i = 0; i < n * n; i += 1) {
      const dx = (i % n) + 0.5 - n / 2;
      const dy = Math.floor(i / n) + 0.5 - n / 2;
      const fade = Math.max(0, 1 - Math.hypot(dx, dy) / (n / 2));
      data[i * 4 + 3] = Math.round(255 * BLOB.alpha * fade * fade);
    }
    const map = new DataTexture(data, n, n);
    map.magFilter = map.minFilter = LinearFilter;
    map.needsUpdate = true;
    const size = BLOB.radius * 2;
    blobParts = [
      new PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    ];
  }
  return new Mesh(...blobParts);
}
