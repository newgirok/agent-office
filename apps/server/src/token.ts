/**
 * 설치별 비밀 토큰 — 설계 §4.4 "토큰".
 *
 * 서버는 시작할 때 `~/.agent-office/token`을 읽는다. 없으면 모든 이벤트를
 * 버린다(서버는 토큰을 만들지 않는다 — 만드는 곳은 설치기 하나, 0단계).
 */

import { timingSafeEqual, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const HOME_DIR_NAME = ".agent-office";

/** `AGENT_OFFICE_HOME` 환경 변수가 있으면 그 경로, 없으면 `<homeDir>/.agent-office`. */
export function agentOfficeHome(
  env: Readonly<Record<string, string | undefined>>,
  homeDir: string,
): string {
  return env.AGENT_OFFICE_HOME || join(homeDir, HOME_DIR_NAME);
}

/** `<home>/token`을 읽는다. 없거나 비어 있으면 `null`. */
export function readToken(home: string): string | null {
  try {
    const content = readFileSync(join(home, "token"), "utf8").trim();
    return content.length > 0 ? content : null;
  } catch {
    return null;
  }
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * `authorization`이 `Bearer <expected>`인지 본다. 길이가 달라도 안전하게 비교하려고
 * 양쪽을 sha256(고정 32바이트)으로 바꾼 뒤 `timingSafeEqual`로 비교한다.
 */
export function tokenMatches(
  expected: string,
  authorization: string | undefined,
): boolean {
  // 빈 토큰은 무엇과도 맞지 않는다 — 빈 값끼리 우연히 같아져 통과하면 안 된다.
  if (expected === "" || authorization === undefined) {
    return false;
  }
  const prefix = "Bearer ";
  if (!authorization.startsWith(prefix)) {
    return false;
  }
  const provided = authorization.slice(prefix.length);
  return timingSafeEqual(sha256(expected), sha256(provided));
}
