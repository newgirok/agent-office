/**
 * 앱 설정 파일(`settings.json`·`window-state.json`) 읽기·쓰기. 이벤트는 여기 쓰지 않는다(S6).
 */

import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

/** 읽어서 JSON으로. 없거나 깨졌으면 `null` — 모양 검사는 부르는 쪽(`parse…`)이 한다. */
export function readJsonFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch {
    return null;
  }
}

/**
 * 같은 폴더의 임시 파일에 쓴 뒤 `rename`으로 바꿔 끼운다 — 쓰는 도중 꺼져도 반쯤 쓴 파일이
 * 남지 않는다.
 */
export function writeJsonFileAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tempPath = `${path}.${process.pid}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  try {
    renameSync(tempPath, path);
  } catch (error) {
    // 바꿔 끼우지 못하면 임시 파일을 남기지 않는다.
    rmSync(tempPath, { force: true });
    throw error;
  }
}
