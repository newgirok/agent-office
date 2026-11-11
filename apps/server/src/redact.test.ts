import { describe, expect, it } from "vitest";
import { BUBBLE_MAX, redact, redactAndTruncate } from "./redact.ts";

describe("redact", () => {
  it.each([
    [
      "private-key",
      "-----BEGIN RSA PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQ(잘림)",
      ["MIIE"],
    ],
    ["url-credentials", "https://alice:pw0rd123@example.com/api", ["pw0rd123"]],
    [
      "github-token",
      "export GH_TOKEN=ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      ["ghp_"],
    ],
    [
      "anthropic-key",
      "ANTHROPIC_API_KEY=sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      ["sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"],
    ],
    [
      "anthropic-key (oauth)",
      "token: sk-ant-oat01-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      ["sk-ant-oat01-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"],
    ],
    [
      "openai-key",
      "export OPENAI_API_KEY=sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ABCDEFGHIJKLMNOP",
      ["sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ABCDEFGHIJKLMNOP"],
    ],
    ["aws-access-key", "AKIAIOSFODNN7EXAMPLE", ["AKIAIOSFODNN7EXAMPLE"]],
    [
      "slack-token",
      "xoxb-1234567890123-1234567890123-abcdefghijklmnopqrstuvwxyz",
      ["abcdefghijklmnopqrstuvwxyz"],
    ],
    ["google-api-key", `AIza${"A".repeat(35)}`, [`AIza${"A".repeat(35)}`]],
    ["stripe-key", "sk_live_abcdefghij1234567890", ["abcdefghij1234567890"]],
    [
      "jwt",
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
      ["SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"],
    ],
    ["bearer", "curl -H 'Authorization: Bearer abc.def.ghi'", ["abc.def.ghi"]],
    ["secret-assignment", "password=hunter2 ./run", ["hunter2"]],
  ] as const)("%s: 가려야 할 값이 사라진다", (ruleName, input, forbidden) => {
    const result = redact(input);
    for (const needle of forbidden) {
      expect(result).not.toContain(needle);
    }
    expect(result).toContain(`[가림:${ruleName.split(" ")[0]}]`);
  });

  it.each([
    [
      "github.com은 github-token에 가려지지 않는다",
      "https://user:ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@github.com/x",
      "github.com",
    ],
  ] as const)("%s", (_label, input, mustContain) => {
    expect(redact(input)).toContain(mustContain);
  });

  // I-1: 환경 변수 꼴 이름(핵심어 앞뒤에 영숫자·_가 붙음)의 값도 가려야 한다.
  it.each([
    ["DB_PASSWORD=hunter2", "hunter2"],
    ["export MYSQL_PWD=hunter2", "hunter2"],
    ["PGPASSWORD=hunter2 psql", "hunter2"],
    ["GITHUB_TOKEN=plainvalue123", "plainvalue123"],
    ["OPENAI_API_KEY=plainvalue123", "plainvalue123"],
    [
      "AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    ],
    ["SECRET_KEY=abc", "=abc"],
    ["access_token=abc123", "abc123"],
    ["auth_token=x", "=x"],
    ["refresh_token=y", "=y"],
  ] as const)("I-1 환경 변수 꼴 이름: %s", (input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain("[가림:secret-assignment]");
  });

  // I-1 확인: 이름(핵심어가 들어간 전체 식별자)은 그대로 남아야 한다.
  it.each([
    ["DB_PASSWORD=hunter2", "DB_PASSWORD"],
    [
      "AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      "AWS_SECRET_ACCESS_KEY",
    ],
  ] as const)("I-1 이름은 남는다: %s", (input, name) => {
    expect(redact(input)).toContain(name);
  });

  // I-2: JSON 꼴("password":"x")도 값만 가려야 한다.
  it.each([
    [`{"password":"x"}`, "x"],
    [`{"password": "hunter 2"}`, "hunter 2"],
  ] as const)("I-2 JSON 꼴: %s", (input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain('"password":');
    expect(result).toContain("[가림:secret-assignment]");
  });

  // I-3: 길이 상한 때문에 긴 토큰이 통째로 남거나 꼬리가 새면 안 된다.
  it("I-3 긴 github-token이 꼬리까지 가려진다", () => {
    const token = "ghp_" + "a".repeat(256);
    const result = redact(`cmd ${token} end`);
    expect(result).not.toContain("a".repeat(10));
    expect(result).toContain("[가림:github-token]");
  });

  it("I-3 긴 github_pat_가 꼬리까지 가려진다", () => {
    const token = "github_pat_" + "b".repeat(300);
    const result = redact(`cmd ${token} end`);
    expect(result).not.toContain("b".repeat(10));
  });

  it("I-3 긴 sk-ant-가 꼬리까지 가려진다", () => {
    const token = "sk-ant-" + "c".repeat(250);
    const result = redact(`cmd ${token} end`);
    expect(result).not.toContain("c".repeat(10));
  });

  it("I-3 긴 sk_live_가 통째로 가려진다", () => {
    const token = "sk_live_" + "d1".repeat(60); // 120자
    const result = redact(`cmd ${token} end`);
    expect(result).not.toContain("d1".repeat(5));
  });

  it("I-3 1200자 payload의 JWT가 Bearer 뒤에서 꼬리까지 가려진다", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.ey" + "A".repeat(1200) + "." + "B".repeat(50);
    const result = redact(`curl -H 'Authorization: Bearer ${jwt}'`);
    expect(result).not.toContain("A".repeat(50));
    expect(result).not.toContain("B".repeat(10));
  });

  it("I-3 1200자 payload의 JWT가 export TOKEN= 뒤에서 꼬리까지 가려진다", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.ey" + "A".repeat(1200) + "." + "B".repeat(50);
    const result = redact(`export TOKEN=${jwt}`);
    expect(result).not.toContain("A".repeat(50));
    expect(result).not.toContain("B".repeat(10));
  });

  it("I-3 password= 뒤 500자+꼬리 비밀이 가려진다", () => {
    const input = "password=" + "a".repeat(500) + "SECRETTAIL ./run";
    const result = redact(input);
    expect(result).not.toContain("SECRETTAIL");
  });

  it("I-3 Bearer 뒤 500자+꼬리 비밀이 가려진다", () => {
    const input = "Authorization: Bearer " + "a".repeat(500) + "TAILSECRET";
    const result = redact(input);
    expect(result).not.toContain("TAILSECRET");
  });

  it("I-3 2만자 넘는 개인 키 본문이 끝까지 가려진다", () => {
    const input = "-----BEGIN PRIVATE KEY-----\n" + "A".repeat(21000);
    const result = redact(input);
    expect(result).not.toContain("A".repeat(50));
  });

  // I-4: 앞뒤 \b 때문에 붙은 토큰이 새면 안 된다.
  it.each([
    ["printf 느낌(글자 그대로 \\n)", "x\\nghp_" + "a".repeat(36), "ghp_"],
    [
      "echo 느낌(글자 그대로 \\n)",
      "a\\nsk-ant-api03-" + "A".repeat(93) + "AA",
      "sk-ant-",
    ],
    [
      "tab 느낌(글자 그대로 \\t)",
      "\\tAKIAIOSFODNN7EXAMPLE",
      "AKIAIOSFODNN7EXAMPLE",
    ],
    ["foo_ 접두", "foo_ghp_" + "a".repeat(36), "ghp_"],
    ["_ 접두", "_ghp_" + "a".repeat(36), "ghp_"],
    ["숫자 접두", "1ghp_" + "a".repeat(36), "ghp_"],
    ["id_ 접두 AKIA", "id_AKIAIOSFODNN7EXAMPLE", "AKIAIOSFODNN7EXAMPLE"],
  ] as const)("I-4 붙은 토큰: %s", (_label, input, forbidden) => {
    expect(redact(input)).not.toContain(forbidden);
  });

  it("I-4 x_ 접두 JWT가 가려진다", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJl";
    const result = redact(`x_${jwt}`);
    expect(result).not.toContain("eyJzdWIiOiIxMjM0NTY3ODkwIn0");
  });

  it("I-4 ghp_<36>_suffix에서 토큰 자체는 가려진다", () => {
    const token = "ghp_" + "a".repeat(36);
    const result = redact(`${token}_suffix`);
    expect(result).not.toContain(token);
  });

  it("I-4 key=AIzaSy<35>_more에서 토큰 자체는 가려진다", () => {
    const value = "A".repeat(35);
    const result = redact(`key=AIza${value}_more`);
    expect(result).not.toContain(value);
  });

  // I-5: 사용자 이름 없는 URL 자격 증명도 가려야 한다.
  it.each([
    ["redis://:hunter2@localhost", "hunter2"],
    ["https://:token123@host", "token123"],
  ] as const)("I-5 사용자 이름 없는 URL: %s", (input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain("[가림:url-credentials]");
  });

  // M-1: URL 비밀번호 속 날것 @·/·#는 마지막 @까지 먹어야 한다.
  it.each([
    ["https://user:p@ss@example.com", "p@ss", "example.com"],
    ["postgres://user:pa/ss@db", "pa/ss", "db"],
    ["https://user:pass#word@host", "pass#word", "host"],
  ] as const)("M-1 날것 문자 섞인 비밀번호: %s", (input, forbidden, kept) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain(kept);
  });

  // M-4: 이미 가린 값은 전체가 [가림:...] 꼴일 때만 건너뛴다.
  it("M-4 이미 가려진 값에 조각이 덧붙으면 통째로 다시 가린다", () => {
    const token = "ghp_" + "a".repeat(36);
    const result = redact(`token=${token}-moresecret`);
    expect(result).not.toContain("moresecret");
    expect(result).not.toContain(token);
  });

  // N-1(2회차): 닫히지 않은 따옴표 값도 가려야 한다(공백·&·;·줄바꿈 전까지, 없으면 끝까지).
  it.each([
    [`password="hunter2`, "hunter2"],
    [`password='hunter2 psql`, "hunter2"],
    [`password="hunter2\nnext line`, "hunter2"],
    [`password="abc" token="def`, "def"],
    [`{"password": "hunter2`, "hunter2"],
    [`DB_PASSWORD="hunter2 ./run`, "hunter2"],
    [`export GITHUB_TOKEN='plainvalue123`, "plainvalue123"],
  ] as const)("N-1 닫히지 않은 따옴표 값: %s", (input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain("[가림:secret-assignment]");
  });

  it("N-1 제대로 닫힌 값은 그대로 가려진다(회귀 확인)", () => {
    const result = redact(`password="abc" token="def`);
    expect(result).not.toContain("abc");
    expect(result).not.toContain("def");
  });

  // 3회차 컨트롤러 결정: 닫히지 않은 따옴표 값은 공백에서 멈추지 않고 그 줄 끝까지 통째로
  // 가린다(줄바꿈이 있으면 거기까지, 없으면 문자열 끝까지).
  it.each([
    [`password='hunter2 psql`, "psql"],
    [`password=" hunter2`, "hunter2"],
    [`password="correct horse battery`, "horse battery"],
  ] as const)(
    "N-1(3회차) 닫히지 않은 따옴표는 줄 끝까지 가려진다: %s",
    (input, forbidden) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
    },
  );

  it("N-1(3회차) 닫히지 않은 따옴표는 줄바꿈까지만 가린다(그 뒤는 남김)", () => {
    const result = redact(`password="hunter2\nnext line`);
    expect(result).not.toContain("hunter2");
    expect(result).toContain("next line");
  });

  // N-2(2회차): url-credentials의 마지막 @까지 가리는 동작은 유지돼야 한다(재확인).
  it.each([
    ["https://user:p@ss@example.com", "p@ss", "example.com"],
    ["postgres://user:pa/ss@db", "pa/ss", "db"],
    ["https://user:pass#word@host", "pass#word", "host"],
    ["redis://:hunter2@localhost", "hunter2", "localhost"],
  ] as const)("N-2 확인용(M-1 재확인): %s", (input, forbidden, kept) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain(kept);
  });

  // 3회차: 스킴 목록을 없애고 일반 규칙으로 바꿨으니, 목록에 없던 스킴도 가려야 한다.
  it.each([
    "mariadb://u:hunter2@h",
    "mssql://u:hunter2@h",
    "sqlserver://u:hunter2@h",
    "jdbc:sqlserver://u:hunter2@h",
    "socks5h://u:hunter2@h",
    "nats://u:hunter2@h",
    "kafka://u:hunter2@h",
    "s3://u:hunter2@h",
    "imaps://u:hunter2@h",
    "bolt://u:hunter2@h",
    "neo4j+s://u:hunter2@h",
    "clickhouse://u:hunter2@h",
    "postgresql+psycopg2://u:hunter2@h",
    "ws+unix://u:hunter2@h",
    "HTTPS://u:hunter2@h",
  ] as const)("3회차 목록 밖 스킴도 가려진다: %s", (input) => {
    const result = redact(input);
    expect(result).not.toContain("hunter2");
    expect(result).toContain("[가림:url-credentials]");
  });

  it("3회차 300자 넘는 비밀번호도 통째로 가려진다", () => {
    const longPassword = "p".repeat(400);
    const result = redact(`https://u:${longPassword}@h`);
    expect(result).not.toContain("p".repeat(50));
    expect(result).toContain("[가림:url-credentials]");
  });

  // F1: 스킴 앞에 숫자·`.`·`-`·`+`가 붙어도(lookbehind가 `[A-Za-z0-9+.-]` 전부를 막으면
  // 스킴이 시작을 못 해 비밀번호가 가려지지 않는 회귀가 있었다) 비밀번호가 가려져야 한다.
  it.each([
    "1.https://u:hunter2@h.com/x",
    "...https://u:hunter2@h.com",
    "-https://u:hunter2@h.com",
    "+https://u:hunter2@h.com",
    "echo 1https://u:hunter2@h",
    "echo 1-https://u:hunter2@h",
  ] as const)("F1 스킴 앞 숫자·구두점도 가려진다: %s", (input) => {
    const result = redact(input);
    expect(result).not.toContain("hunter2");
    expect(result).toContain("[가림:url-credentials]");
  });

  // Minor(2회차, secret-assignment): 구분자 꼴을 넓힌다.
  it.each([
    ["DB_PASSWORD := hunter2", "hunter2"],
    ["PASSWORD ?= hunter2", "hunter2"],
    [`'password' => 'hunter2'`, "hunter2"],
    ["password=: hunter2", "hunter2"],
    ["password=\nhunter2", "hunter2"],
  ] as const)("Minor 구분자 꼴: %s", (input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain("[가림:secret-assignment]");
  });

  // Minor(2회차): 핵심어 뒤 긴 접미사(상한 64자)와 private_key 핵심어.
  it("Minor 핵심어 뒤 긴 접미사(상한 64자)도 이름으로 남고 값은 가려진다", () => {
    const result = redact("TOKEN_FOR_DEPLOYMENT_PRODUCTION_ENV=plainvalue");
    expect(result).not.toContain("plainvalue");
    expect(result).toContain("TOKEN_FOR_DEPLOYMENT_PRODUCTION_ENV");
  });

  it("Minor private_key 핵심어도 가려진다", () => {
    const result = redact("PRIVATE_KEY=abc");
    expect(result).not.toContain("=abc");
    expect(result).toContain("PRIVATE_KEY");
  });

  // 3회차 Minor: 공백 없는 ?=, ==·===도 구분자로 본다.
  it.each([
    ["PASSWORD?=hunter2", "hunter2"],
    [`password === 'hunter2'`, "hunter2"],
    [`password == "hunter2"`, "hunter2"],
  ] as const)("3회차 Minor 구분자: %s", (input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain("[가림:secret-assignment]");
  });

  // 남겨 둘 것(3회차 확인): 이름 꼬리 64자 초과·JSON 이스케이프 따옴표·DB_PASS=는 손대지 않았다
  // (지시대로 새 테스트를 추가하지 않음 — 2회차에서 추가한 DB_PASS= 테스트만 그대로 유지).

  // 남겨 둘 것(2회차 확인): DB_PASS=는 pass 오탐 방지를 위해 그대로 둔다.
  it("DB_PASS=는 pass 핵심어가 없어 그대로", () => {
    expect(redact("DB_PASS=hunter2")).toBe("DB_PASS=hunter2");
  });

  it.each([
    ["일반 명령은 그대로", "git push origin main"],
    ["sk-learn 설치 안내는 그대로", "sk-learn 설치"],
    ["token이라는 평범한 단어는 그대로", "token 개수 세기"],
    ["AKIA로 시작하는 질문은 그대로", "AKIA가 뭐야"],
    ["private key라는 일반 단어는 그대로", "private key management"],
    ["user:pass@ 없는 URL은 그대로", "https://example.com/path"],
    ["gh[pousr]_ 형식이 아닌 gh는 그대로", "gh-pages 배포"],
    ["sk-ant- 뒤 하이픈이 없으면 그대로", "sk-ant 이야기"],
    ["xoxo는 xox[baprs]-가 아니므로 그대로", "xoxo 인사"],
    ["AIza 뒤 35자가 없으면 그대로", "AIza가 궁금해"],
    ["sk_live_ 뒤 밑줄이 없으면 그대로", "sk_live 할인"],
    ["eyJ로 시작하지 않으면 그대로", "eyes 감았다"],
    ["bear는 bearer가 아니므로 그대로", "bear in mind"],
    ["= 나 : 없는 password는 그대로", "my password is strong"],
    ["password 바꾸는 법도 그대로", "password 바꾸는 법"],
  ] as const)("%s", (_label, input) => {
    expect(redact(input)).toBe(input);
  });

  it("redacts before truncating", () => {
    const s = "x".repeat(70) + " ghp_" + "a".repeat(36);
    expect(redactAndTruncate(s)).not.toMatch(/ghp_|aaaa/);
    expect(redactAndTruncate(s).length).toBeLessThanOrEqual(80);
  });
});

describe("redactAndTruncate", () => {
  it("uses BUBBLE_MAX by default", () => {
    expect(BUBBLE_MAX).toBe(80);
    const s = "x".repeat(200);
    const result = redactAndTruncate(s);
    expect(result.length).toBe(80);
    expect(result.endsWith("…")).toBe(true);
  });

  it("leaves short text untouched", () => {
    expect(redactAndTruncate("git push origin main")).toBe(
      "git push origin main",
    );
  });

  it("respects a custom max", () => {
    const result = redactAndTruncate("x".repeat(20), 10);
    expect(result.length).toBe(10);
    expect(result.endsWith("…")).toBe(true);
  });

  it("stays well under 100ms for adversarial 200,000-char-ish inputs", () => {
    const inputs: Record<string, string> = {
      "a*200000": "a".repeat(200000),
      "=*200000": "=".repeat(200000),
      "a=*50000": "a=".repeat(50000),
      "BEGIN PRIVATE KEY+A*100000":
        "-----BEGIN PRIVATE KEY-----" + "A".repeat(100000),
      "a://:*396 *500": ("a://" + ":".repeat(396)).repeat(500),
      "DB_PASSWORD*20000": "DB_PASSWORD".repeat(20000),
      // N-2(2회차): 넓힌 url-credentials 허용 글자 때문에 느려졌던 적대적 입력.
      "abcdefghijklmnop://:*10000": "abcdefghijklmnop://:".repeat(10000),
      "a://u:p*60 *3000": ("a://u:" + "p".repeat(60)).repeat(3000),
      "a://:*40000": "a://:".repeat(40000),
      // 확인 요청: password=" 반복 20만 자 안팎(닫히지 않은 따옴표가 계속 나옴).
      'password="*20000': 'password="'.repeat(20000),
      // 3회차: 스킴 목록을 없앤 뒤 흔한 스킴이 반복되는 적대적 입력.
      "ws://*40000": "ws://".repeat(40000),
      "wss://*33333": "wss://".repeat(33333),
      "git://*33333": "git://".repeat(33333),
      "https://:*22222": "https://:".repeat(22222),
    };
    let worst = { label: "", ms: 0 };
    for (const [label, input] of Object.entries(inputs)) {
      redactAndTruncate(input); // JIT 예열(첫 실행 비용이 측정에 섞이지 않게)
      // F3: 환경 잡음(GC·스케줄링 등)으로 가끔 한 번 튀는 측정이 실패를 만들던 것을 막기 위해
      // 3회 재서 최소값으로 판정한다 — 재앙적 백트래킹이면 수 초 단위라 어떤 값을 재도 100ms를
      // 넘으므로 검출력은 그대로다. 상한(100ms) 자체는 바꾸지 않는다.
      let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        redactAndTruncate(input);
        const ms = performance.now() - start;
        if (ms < best) {
          best = ms;
        }
      }
      if (best > worst.ms) {
        worst = { label, ms: best };
      }
      expect(best, `${label}: ${best.toFixed(2)}ms`).toBeLessThan(100);
    }
    // 가장 느린 입력을 리포트에 적기 위해 테스트 출력에 남긴다.
    console.log(
      "가장 느린 적대적 입력:",
      worst.label,
      worst.ms.toFixed(2) + "ms",
    );
  });

  it("never throws regardless of input shape", () => {
    const inputs = ["", " ", "\u0000", "🙂".repeat(1000), "-----BEGIN"];
    for (const input of inputs) {
      expect(() => redactAndTruncate(input)).not.toThrow();
    }
  });

  // M-5: 자르기가 서로게이트 쌍(이모지)을 반으로 자르지 않는다.
  it("does not split a surrogate pair when truncating", () => {
    const s = "x".repeat(78) + "🙂🙂";
    const result = redactAndTruncate(s);
    expect(result).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(result).not.toMatch(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });
});
