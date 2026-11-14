import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJsonFile, writeJsonFileAtomic } from "./json-file.ts";

describe("json-file", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "agent-office-json-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("쓴 값을 그대로 읽는다", () => {
    const file = join(dir, "settings.json");
    writeJsonFileAtomic(file, { notifyDone: true });
    expect(readJsonFile(file)).toEqual({ notifyDone: true });
  });

  it("덮어쓴 뒤 임시 파일이 남지 않는다", () => {
    const file = join(dir, "window-state.json");
    writeJsonFileAtomic(file, { x: 1 });
    writeJsonFileAtomic(file, { x: 2 });
    expect(readdirSync(dir)).toEqual(["window-state.json"]);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ x: 2 });
  });

  it("없는 파일·깨진 JSON은 null(던지지 않음)", () => {
    expect(readJsonFile(join(dir, "missing.json"))).toBeNull();
    const broken = join(dir, "broken.json");
    writeFileSync(broken, "{ not json");
    expect(readJsonFile(broken)).toBeNull();
  });

  it("쓸 폴더가 없으면 만든다", () => {
    const file = join(dir, "nested", "settings.json");
    writeJsonFileAtomic(file, { a: true });
    expect(readJsonFile(file)).toEqual({ a: true });
  });
});
