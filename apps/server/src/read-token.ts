/**
 * `/ws` 읽기 토큰 — 3단계 설계 §3.4.
 *
 * hook 토큰(쓰기, `token.ts`)과 따로 둔다 — 하나가 새도 다른 하나는 안전하다. 실행마다
 * 새로 만들어 메모리에만 두고(디스크 X), 화면은 WS 주소 쿼리 `?token=`으로 붙인다.
 * 값은 로그·오류·카운터에 넣지 않는다(S4).
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const READ_TOKEN_BYTES = 32;

/** 32바이트 난수를 소문자 hex 64자로. */
export function createReadToken(): string {
  return randomBytes(READ_TOKEN_BYTES).toString("hex");
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * `provided`가 `expected`와 같은지 상수 시간으로 본다. 길이가 달라도 안전하게 비교하려고
 * 양쪽을 sha256(고정 32바이트)으로 바꾼 뒤 `timingSafeEqual`로 비교한다(`tokenMatches`와
 * 같은 방식).
 */
export function readTokenMatches(
  expected: string,
  provided: string | null,
): boolean {
  // 빈 토큰은 무엇과도 맞지 않는다 — 빈 값끼리 우연히 같아져 통과하면 안 된다.
  if (expected === "" || provided === null) {
    return false;
  }
  return timingSafeEqual(sha256(expected), sha256(provided));
}

const READ_TOKEN_SHAPE = /^[0-9a-f]{64}$/;

/**
 * 환경 변수(`AGENT_OFFICE_READ_TOKEN`) 값이 `createReadToken()`이 만드는 모양(소문자 hex
 * 64자)이면 그대로 쓰고, 아니면 새로 만든다 — `1` 같은 약한 값으로 토큰이 맞춰지지 않게.
 * `rejected`는 값이 있었는데 모양이 달라 버렸을 때만 true(없거나 빈 값은 "안 줌"으로 본다).
 */
export function pickReadToken(envValue: string | undefined): {
  token: string;
  rejected: boolean;
} {
  if (envValue !== undefined && READ_TOKEN_SHAPE.test(envValue)) {
    return { token: envValue, rejected: false };
  }
  return {
    token: createReadToken(),
    rejected: envValue !== undefined && envValue !== "",
  };
}
