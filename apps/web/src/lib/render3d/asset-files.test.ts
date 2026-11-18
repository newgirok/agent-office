/**
 * 3D 에셋 폴더 검사 — Node `fs`로 `src/assets/office-3d/`를 직접 읽는다(GLB는 헤더·JSON
 * 청크만). 앱 CSP(`default-src 'self'`) 안에서 같은 출처 파일로만 읽히는지, 예산·라이선스·
 * manifest와 폴더가 맞는지 본다. Node 타입이 필요해 `tsconfig.node.json`이 검사한다.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ANIMATION_URLS,
  ASSET_BUDGET_BYTES,
  CHARACTER_CLIPS,
  CHARACTER_LOOKS,
  FURNITURE_URLS,
  TEXTURE_URLS,
} from "./asset-manifest.ts";

const ROOT = fileURLToPath(new URL("../../assets/office-3d/", import.meta.url));
const MODEL_EXTENSIONS = [".glb", ".gltf"];
const FILE_EXTENSIONS = [...MODEL_EXTENSIONS, ".bin", ".png"];
const FORBIDDEN_EXTENSIONS = [
  "KHR_draco_mesh_compression",
  "EXT_meshopt_compression",
  "KHR_texture_basisu",
];

interface GltfJson {
  readonly images?: readonly { uri?: string; bufferView?: number }[];
  readonly buffers?: readonly { uri?: string }[];
  readonly extensionsUsed?: readonly string[];
  readonly animations?: readonly { name?: string }[];
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

/** GLB는 12바이트 헤더 뒤 첫 청크(JSON)만 읽는다. */
function readGltfJson(file: string): GltfJson {
  const bytes = readFileSync(file);
  if (extname(file) === ".gltf")
    return JSON.parse(bytes.toString("utf8")) as GltfJson;
  expect(bytes.toString("latin1", 0, 4)).toBe("glTF");
  expect(bytes.toString("latin1", 16, 20)).toBe("JSON");
  const length = bytes.readUInt32LE(12);
  return JSON.parse(bytes.toString("utf8", 20, 20 + length)) as GltfJson;
}

/** manifest URL(`…/assets/office-3d/<상대 경로>`) → 폴더 안 파일 경로. */
function fileOfUrl(url: string): string {
  const rel = url.split("/assets/office-3d/")[1];
  if (rel === undefined) throw new Error(`office-3d 밖의 URL: ${url}`);
  return join(ROOT, decodeURIComponent(rel));
}

/** 폴더에 남아 있지만 읽지 않는 파일 — 6단계에서 노트북으로 바꾼 모니터·키보드, 8단계에서
 * 코드 도형(문짝 책상·CRT·파일 캐비닛)으로 바꾸거나 놓지 않던 모델. 파일과 에셋 대장 정리는
 * 머지 뒤 문서 단계에서 정한다. */
const KEPT_UNUSED = [
  "bookcase-open",
  "books",
  "coat-rack-standing",
  "computer-keyboard",
  "computer-screen",
  "desk",
  "kitchen-cabinet",
  "lamp-round-floor",
  "lamp-square-table",
  "laptop",
  "lounge-chair",
  "plant-small-1",
  "plant-small-2",
  "side-table",
].map((name) => join("furniture", `${name}.glb`));

const files = listFiles(ROOT);
const models = files.filter((file) => MODEL_EXTENSIONS.includes(extname(file)));
const characterUrls = [...new Set(CHARACTER_LOOKS.map((look) => look.model))];
const manifestUrls = [
  ...Object.values(FURNITURE_URLS),
  ...characterUrls,
  ...ANIMATION_URLS,
  ...Object.values(TEXTURE_URLS),
];

describe("office-3d 에셋 파일", () => {
  it("폴더 합계가 예산(5 MB) 이하", () => {
    const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
    expect(ASSET_BUDGET_BYTES).toBe(5 * 1024 * 1024);
    expect(total).toBeLessThanOrEqual(ASSET_BUDGET_BYTES);
  });

  it("glTF는 박힌 이미지·data:·http URI 없이 같은 출처 파일만 가리킨다", () => {
    expect(models.length).toBeGreaterThan(0);
    for (const model of models) {
      const json = readGltfJson(model);
      for (const image of json.images ?? []) {
        expect(image.bufferView, model).toBeUndefined();
        const uri = image.uri ?? "";
        expect(uri, model).not.toMatch(/^(data:|https?:)/i);
        expect(Object.keys(TEXTURE_URLS), model).toContain(basename(uri));
      }
      for (const buffer of json.buffers ?? []) {
        if (buffer.uri === undefined) continue; // GLB 안 BIN 청크
        expect(buffer.uri, model).not.toMatch(/^(data:|https?:)/i);
        expect(extname(buffer.uri), model).toBe(".bin");
        expect(existsSync(join(dirname(model), buffer.uri)), model).toBe(true);
      }
    }
  });

  it("Draco·Meshopt·Basis 압축을 쓰지 않는다", () => {
    for (const model of models) {
      const used = readGltfJson(model).extensionsUsed ?? [];
      for (const name of FORBIDDEN_EXTENSIONS)
        expect(used, model).not.toContain(name);
    }
  });

  it("CHARACTER_CLIPS는 모두 캐릭터·애니메이션 파일에 실제로 있다", () => {
    const names = new Set(
      [...characterUrls, ...ANIMATION_URLS].flatMap((url) =>
        (readGltfJson(fileOfUrl(url)).animations ?? []).map(
          (clip) => clip.name,
        ),
      ),
    );
    expect(CHARACTER_CLIPS.length).toBeGreaterThan(0);
    for (const clip of CHARACTER_CLIPS) expect(names).toContain(clip);
  });

  it("하위 폴더마다 동봉 라이선스 파일이 있다", () => {
    const folders = readdirSync(ROOT, { withFileTypes: true }).filter((entry) =>
      entry.isDirectory(),
    );
    expect(folders.length).toBeGreaterThan(0);
    for (const folder of folders) {
      expect(
        existsSync(join(ROOT, folder.name, "License.txt")),
        folder.name,
      ).toBe(true);
    }
  });

  it("manifest URL은 모두 폴더의 파일이고, 폴더의 모델·텍스처는 (남겨 둔 것 빼고) 모두 manifest가 쓴다", () => {
    const used = new Set(manifestUrls.map(fileOfUrl));
    for (const file of used) expect(existsSync(file), file).toBe(true);
    const referencedBins = models.flatMap((model) =>
      (readGltfJson(model).buffers ?? []).flatMap((buffer) =>
        buffer.uri === undefined ? [] : [join(dirname(model), buffer.uri)],
      ),
    );
    for (const bin of referencedBins) used.add(bin);
    const leftovers = files.filter(
      (file) => FILE_EXTENSIONS.includes(extname(file)) && !used.has(file),
    );
    expect(leftovers.map((file) => relative(ROOT, file)).sort()).toEqual(
      KEPT_UNUSED,
    );
  });

  it("노트북·Kenney 책상·열린 책장은 로드 목록에 없다(8단계 — 코드 도형)", () => {
    const names = Object.values(FURNITURE_URLS).map((url) =>
      basename(fileOfUrl(url)),
    );
    for (const name of ["laptop.glb", "desk.glb", "bookcase-open.glb"]) {
      expect(names).not.toContain(name);
    }
  });

  it("외형이 8가지 이상", () => {
    const looks = new Set(CHARACTER_LOOKS.map((look) => JSON.stringify(look)));
    expect(looks.size).toBeGreaterThanOrEqual(8);
  });
});
