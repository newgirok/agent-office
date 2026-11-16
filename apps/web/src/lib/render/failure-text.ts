/**
 * 막힘 말풍선 사람 말 — 설계 §2.2. 서버 `apps/server/src/state.ts`의 `StopFailure`
 * 처리가 만드는 `막힘: ${error}` 형식과의 이음새다(server·계약은 그대로, web이
 * 보일 때만 바꾼다). `error` 값은 Claude Code hook 문서의 `StopFailure` 오류 종류
 * 12가지. 정확히 `막힘: <알려진 종류>`만 바꾸고, 모르는 모양은 받은 글 그대로
 * (서버 문구가 바뀌어도 날 글로 돌아갈 뿐). 글은 `textContent`로만 쓴다(S5).
 */

export const FAILED_DEFAULT = "막혔어요";

export const FAILURE_REASONS: Readonly<Record<string, string>> = {
  rate_limit: "사용량 한도",
  overloaded: "서버 과부하",
  authentication_failed: "로그인 필요",
  oauth_org_not_allowed: "조직 권한 없음",
  account_on_hold: "계정 보류",
  billing_error: "결제 문제",
  invalid_request: "잘못된 요청",
  model_not_found: "모델 없음",
  server_error: "서버 오류",
  max_output_tokens: "출력 길이 한도",
  cloud_credential_error: "클라우드 인증 오류",
  unknown: "알 수 없는 오류",
};

const SERVER_FORMAT = /^막힘: ([a-z_]+)$/;

export function failureText(bubble: string): string {
  if (bubble === "") return FAILED_DEFAULT;
  const code = SERVER_FORMAT.exec(bubble)?.[1];
  // `Object.hasOwn` — `constructor`·`__proto__` 같은 프로토타입 키는 모르는 모양으로.
  if (code === undefined || !Object.hasOwn(FAILURE_REASONS, code)) {
    return bubble;
  }
  return `${FAILED_DEFAULT} · ${FAILURE_REASONS[code]}`;
}
