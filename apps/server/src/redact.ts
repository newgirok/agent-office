/**
 * 비밀값 가리기 — 설계 §4.5.
 *
 * 정규식은 gitleaks(MIT, v8.30.1) 규칙(config/gitleaks.toml,
 * https://raw.githubusercontent.com/gitleaks/gitleaks/master/config/gitleaks.toml)에서
 * 옮겼다. Go RE2 문법(`(?-i:…)`·`(?i)`)은 JS로 풀어 쓰고, 길이는 설계 문서·작업 지시에 따라
 * 느슨하게(최소 길이만 확인) 두어 실제 토큰 형식이 조금 달라도 가려지게 했다.
 * 모든 정규식은 `g` 플래그를 쓰고, 중첩 수량자 없이 길이 상한(`{n,m}`)을 둬 재앙적
 * 백트래킹을 피한다.
 */

export const BUBBLE_MAX = 80;

type Rule = {
  readonly name: string;
  readonly regex: RegExp;
  /** 기본은 일치한 전체를 `[가림:<name>]`로 바꾼다. 일부 규칙만 앞부분(스킴·이름)을 남긴다. */
  readonly replace?: (...match: string[]) => string;
};

const tag = (name: string): string => `[가림:${name}]`;

const rules: readonly Rule[] = [
  {
    // gitleaks "private-key": (?i)-----BEGIN[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----[\s\S-]{64,}?KEY(?: BLOCK)?-----
    // 끝이 잘려도(닫는 줄 없이 로그가 끊겨도) 끝까지 가리도록, 닫는 줄이 없으면 문자열 끝까지 본다.
    name: "private-key",
    regex:
      /-----BEGIN[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----(?:[\s\S]{0,20000}?-----END[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----|[\s\S]{0,20000})/gi,
  },
  {
    // gitleaks에 해당 이름의 규칙 없음(자체 규칙, 설계 §4.5 표 2행): scheme://user:pass@ → 스킴은 남기고 자격 증명만 가린다.
    name: "url-credentials",
    regex:
      /([a-zA-Z][a-zA-Z0-9+.-]{0,30}:\/\/)[^\s/?#@'"`]{1,100}:[^\s/?#@'"`]{1,300}@/g,
    replace: (_m, scheme) => `${scheme}${tag("url-credentials")}`,
  },
  {
    // gitleaks "github-pat": ghp_[0-9a-zA-Z]{36} · "github-fine-grained-pat": github_pat_\w{82}
    // 작업 지시대로 길이를 느슨하게: 접두사 뒤 [0-9a-zA-Z]{36,}.
    name: "github-token",
    regex:
      /\bgh[pousr]_[0-9a-zA-Z]{36,255}\b|\bgithub_pat_[0-9a-zA-Z_]{36,255}\b/g,
  },
  {
    // gitleaks "anthropic-api-key": \b(sk-ant-api03-[a-zA-Z0-9_-]{93}AA)…
    // 작업 지시대로 느슨하게: sk-ant- 뒤 영숫자·-·_ 20자 이상(OAuth sk-ant-oat01-… 포함).
    name: "anthropic-key",
    regex: /\bsk-ant-[A-Za-z0-9_-]{20,200}\b/g,
  },
  {
    // gitleaks "openai-api-key": \b(sk-(?:proj|svcacct|admin)-…T3BlbkFJ…|sk-[a-zA-Z0-9]{20}T3BlbkFJ…)…
    // 느슨하게: sk-(proj-|svcacct-|admin-)? 뒤 영숫자·-·_ 20자 이상.
    name: "openai-key",
    regex: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,200}\b/g,
  },
  {
    // gitleaks "aws-access-token": \b((?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16})\b
    name: "aws-access-key",
    regex: /\b(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16}\b/g,
  },
  {
    // gitleaks "slack-bot-token": xoxb-[0-9]{10,13}-[0-9]{10,13}[a-zA-Z0-9-]* · "slack-app-token": (?i)xapp-\d-[A-Z0-9]+-\d-[a-z0-9]+
    // 설계 §4.5 표 3행대로 xox[baprs]- 전체로 느슨하게 넓히고 길이 상한을 둔다.
    name: "slack-token",
    regex:
      /\bxox[baprs]-[A-Za-z0-9-]{10,200}\b|\bxapp-[A-Za-z0-9-]{10,200}\b/gi,
  },
  {
    // gitleaks "gcp-api-key": \b(AIza[\w-]{35})(?:[\x60'"\s;]|\\[nr]|$)
    name: "google-api-key",
    regex: /\bAIza[\w-]{35}\b/g,
  },
  {
    // gitleaks "stripe-access-token": \b((?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,99})…
    name: "stripe-key",
    regex: /\b(?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,99}\b/g,
  },
  {
    // gitleaks "jwt": \b(ey[a-zA-Z0-9]{17,}\.ey[a-zA-Z0-9/\\_-]{17,}\.(?:[a-zA-Z0-9/\\_-]{10,}={0,2})?)…
    // 길이 상한을 둬 재앙적 백트래킹을 피한다.
    name: "jwt",
    regex:
      /\bey[a-zA-Z0-9]{17,1000}\.ey[a-zA-Z0-9/\\_-]{17,1000}\.(?:[a-zA-Z0-9/\\_-]{10,1000}={0,2})?/g,
  },
  {
    // gitleaks에 별도 규칙 없음(Authorization 헤더 값, 설계 §4.5 표 5행).
    name: "bearer",
    regex: /\bBearer\s+[^\s'"`;]{1,500}/gi,
  },
  {
    // gitleaks "generic-api-key"를 작업 지시의 고정 이름 목록으로 좁힌 버전(설계 §4.5 표 6행).
    // 이름은 남기고 값만 가린다: 따옴표로 감쌌으면 따옴표 안 전체, 아니면 공백·&·; 전까지.
    name: "secret-assignment",
    regex:
      /\b(password|passwd|pwd|token|secret|api_key|apikey|api-key|access_key|access-key|client_secret)(\s*[=:]\s*)("[^"]{0,500}"|'[^']{0,500}'|[^\s&;]{1,500})/gi,
    replace: (_m, name: string, sep: string, value: string) => {
      // 이미 다른 규칙이 가린 값은 다시 가리지 않는다(더 구체적인 규칙 이름을 남겨 둔다).
      if (value.startsWith("[가림:")) {
        return `${name}${sep}${value}`;
      }
      return `${name}${sep}${tag("secret-assignment")}`;
    },
  },
];

/** 설계 §4.5 순서대로 규칙을 적용한다. 바뀐 자리는 `[가림:<규칙 이름>]`로 남는다. */
export function redact(text: string): string {
  let result = text;
  for (const rule of rules) {
    result = result.replace(rule.regex, rule.replace ?? (() => tag(rule.name)));
  }
  return result;
}

/** 가린 뒤 자른다(먼저 자르면 접두사 규칙이 조각을 못 잡는다). */
export function redactAndTruncate(
  text: string,
  max: number = BUBBLE_MAX,
): string {
  const redacted = redact(text);
  if (redacted.length <= max) {
    return redacted;
  }
  return redacted.slice(0, max - 1) + "…";
}
