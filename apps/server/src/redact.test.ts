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
    // auth-header가 bearer보다 먼저 와서 "Authorization: Bearer x"를 먼저 가리므로(작업 지시
    // 순서 요구), bearer 전용 테스트는 Authorization 헤더가 아닌 자리의 Bearer를 쓴다.
    ["bearer", "curl -H 'X-Auth: Bearer abc.def.ghi'", ["abc.def.ghi"]],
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

  // Task4: 비밀값 가리기 넓히기(설계 §3.5) — curl -u/--user, Authorization·Cookie 헤더,
  // glpat·npm 토큰, 비밀 플래그, mysql·sshpass -p.
  it.each([
    ["curl-auth-user", "curl -u admin:hunter2 https://x", "hunter2"],
    ["curl-auth-user (--user=)", "curl --user=admin:hunter2 x", "hunter2"],
    [
      "auth-header (curl -H, 이중 인용)",
      'curl -H "Authorization: Basic YWRtaW46aHVudGVyMg==" x',
      "YWRtaW46aHVudGVyMg==",
    ],
    [
      "auth-header (token 스킴)",
      "Authorization: token ghx_abcdefgh12345678",
      "ghx_abcdefgh12345678",
    ],
    [
      "auth-header (Proxy-Authorization)",
      "Proxy-Authorization: Basic YWRtaW46aHVudGVyMg==",
      "YWRtaW46aHVudGVyMg==",
    ],
    [
      "cookie (Cookie)",
      "Cookie: session=abc123def456; theme=dark",
      "abc123def456",
    ],
    [
      "cookie (Set-Cookie)",
      "Set-Cookie: sid=abc123def456; Path=/",
      "abc123def456",
    ],
    [
      "gitlab-token (옛 20자)",
      "glpat-abcdefghij1234567890",
      "abcdefghij1234567890",
    ],
    [
      "gitlab-token (새 routable 형식)",
      "glpat-bzox79Of-KE9FD2LjoXXF4CvyxA.0r03gxo7s",
      "bzox79Of-KE9FD2LjoXXF4CvyxA",
    ],
    ["npm-token", `npm_${"a".repeat(36)}`, "a".repeat(36)],
    ["secret-flag (--password 공백)", "mytool --password hunter2", "hunter2"],
    ["secret-flag (--password=)", "mytool --password=hunter2", "hunter2"],
    ["secret-flag (--token)", "cli --token abcdef123456", "abcdef123456"],
    ["secret-flag (--api-key=)", "cli --api-key=abcdef123456", "abcdef123456"],
    [
      "attached-password (mysql -p 붙은 값)",
      "mysql -u root -phunter2 db",
      "hunter2",
    ],
    [
      "attached-password (mysqldump -p 붙은 값)",
      "mysqldump -phunter2 db",
      "hunter2",
    ],
    [
      "attached-password (sshpass -p 공백)",
      "sshpass -p hunter2 ssh host",
      "hunter2",
    ],
  ] as const)("Task4 가려야 함: %s", (ruleLabel, input, forbidden) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    const ruleName = ruleLabel.split(" ")[0];
    expect(result).toContain(`[가림:${ruleName}]`);
  });

  // Task4: 애매해 보여도 placeholder·파일 경로·단독 -p 등은 그대로 둬야 한다(최소 목록).
  it.each([
    "mytool --password-file ./p.txt",
    "git commit -p",
    "ls -p",
    "mysql -u root -p db",
    "curl -u $USER:$PASS x",
    "curl -u '<user>:<pass>' x",
    "mytool --password changeme",
    "npm install",
    "npm_config_cache=/tmp",
    "Cookie:",
  ] as const)("Task4 가리면 안 됨: %s", (input) => {
    expect(redact(input)).toBe(input);
  });

  it("Task4 80자 경계에 걸친 --password 값도 조각이 새지 않는다", () => {
    const s = "x".repeat(70) + " --password hunter2";
    const result = redactAndTruncate(s);
    expect(result).not.toContain("hunter2");
    expect(result.length).toBeLessThanOrEqual(80);
  });

  // Fix round 1(리뷰·보안 점검): F2(따옴표 값이 샘)·F3(curl -U·--proxy-user·붙여 씀)·
  // F4(allowlist 너무 넓음)·F5(대소문자·이름 범위 넓힘)·Minor를 한 표로 모은다. 라벨에서
  // 규칙 이름을 유추하지 않고 기대 태그를 직접 적는다(F5처럼 라벨이 규칙 이름과 다른 경우가
  // 있어서).
  it.each([
    [
      "F2 auth-header: node -e 단일 인용 값",
      "node -e \"fetch(u,{headers:{Authorization:'Basic RkFLRTpGQUtF'}})\"",
      "RkFLRTpGQUtF",
      "auth-header",
    ],
    [
      "F2 auth-header: JSON 값",
      '{"Authorization":"Basic RkFLRTpGQUtF"}',
      "RkFLRTpGQUtF",
      "auth-header",
    ],
    [
      "F2 cookie: 이스케이프된 이중 인용 값",
      'curl -H "Cookie: sid=\\"FAKEcookieVAL123\\"" https://x',
      "FAKEcookieVAL123",
      "cookie",
    ],
    [
      "F2 cookie: 세미콜론 뒤 단일 인용 값",
      "Cookie: a=1; session='abc123def456'",
      "abc123def456",
      "cookie",
    ],
    [
      "F2 curl-auth-user: 전체가 이중 인용",
      'curl -u "admin:hun ter2"',
      "hun ter2",
      "curl-auth-user",
    ],
    [
      "F2 curl-auth-user: 비밀번호만 이중 인용",
      'curl -u admin:"hunter2"',
      "hunter2",
      "curl-auth-user",
    ],
    [
      "F2 attached-password: mysql -p 뒤 단일 인용(공백 포함)",
      "mysql -p'hunter 2'",
      "hunter 2",
      "attached-password",
    ],
    [
      "F2 secret-flag: 이중 인용(공백 포함)",
      'mytool --password "fake pass 123"',
      "fake pass 123",
      "secret-flag",
    ],
    [
      "F2 secret-flag: 단일 인용(공백 포함)",
      "--password 'hun ter2'",
      "hun ter2",
      "secret-flag",
    ],
    [
      "F2 secret-flag: 안 닫힌 이중 인용",
      '--password "hunter2',
      "hunter2",
      "secret-flag",
    ],
    [
      "F3 curl-auth-user: -u 붙여 씀",
      "curl -uadmin:fakepass123",
      "fakepass123",
      "curl-auth-user",
    ],
    [
      "F3 curl-auth-user: -U",
      "curl -U admin:fakepass123",
      "fakepass123",
      "curl-auth-user",
    ],
    [
      "F3 curl-auth-user: --proxy-user",
      "curl --proxy-user admin:fakepass123",
      "fakepass123",
      "curl-auth-user",
    ],
    [
      "F3 attached-password: sshpass -p 붙여 씀",
      "sshpass -pfakepass123",
      "fakepass123",
      "attached-password",
    ],
    [
      "F3 attached-password: sshpass -p 붙여 씀+인용",
      'sshpass -p"hunter2"',
      "hunter2",
      "attached-password",
    ],
    [
      "F4 secret-flag: ${VAR:-값} 꼴은 placeholder 아님",
      "mytool --password ${PW:-fakepass123}",
      "fakepass123",
      "secret-flag",
    ],
    [
      "F4 secret-flag: $(공백 있는 명령) 꼴은 placeholder 아님",
      "mytool --password $(echo fakepass123)",
      "fakepass123",
      "secret-flag",
    ],
    [
      "F5 secret-flag: 대문자 --PASSWORD",
      "mytool --PASSWORD hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "F5 secret-flag: --db-password(접두 붙음)",
      "mytool --db-password hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "F5 secret-flag: --access-token(접두 붙음)",
      "cli --access-token abc123456",
      "abc123456",
      "secret-flag",
    ],
    [
      "F5 secret-flag: --passphrase",
      "cli --passphrase hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "F5 attached-password: 대문자 MYSQL",
      "MYSQL -phunter2 db",
      "hunter2",
      "attached-password",
    ],
    [
      "F5 attached-password: 대문자 SSHPASS",
      "SSHPASS -p hunter2 ssh host",
      "hunter2",
      "attached-password",
    ],
    [
      "F5 attached-password: mysqladmin(mysql 계열 확장)",
      "mysqladmin -phunter2",
      "hunter2",
      "attached-password",
    ],
    [
      "Minor attached-password: mariadb",
      "mariadb -phunter2 db",
      "hunter2",
      "attached-password",
    ],
    [
      "Minor attached-password: mariadb-dump",
      "mariadb-dump -phunter2 db",
      "hunter2",
      "attached-password",
    ],
  ] as const)(
    "Fix round 1 가려야 함: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );

  // Fix round 1: F4 — 공백 없는 $(명령) 하나·단순 ${VAR}는 여전히 placeholder로 안 가린다(회귀 확인).
  it.each(["mytool --password ${VAR}", "mytool --password $(cat)"] as const)(
    "Fix round 1 가리면 안 됨(F4 회귀): %s",
    (input) => {
      expect(redact(input)).toBe(input);
    },
  );

  // Fix round 1: R2(리뷰) — secret-flag 값이 `--`로 시작하면 값으로 보지 않는다.
  it("Fix round 1 R2: --password --verbose는 그대로(다음 플래그를 값으로 안 삼킨다)", () => {
    expect(redact("mytool --password --verbose")).toBe(
      "mytool --password --verbose",
    );
  });

  it("Fix round 1 R2: --password --token은 --token만 따로 가려진다", () => {
    const result = redact("mytool --password --token abc123456");
    expect(result).not.toContain("abc123456");
    expect(result).toContain("--token [가림:secret-flag]");
  });

  it("Fix round 1 R2: 한 개 대시 값(--password -x)은 지금처럼 가려진다", () => {
    expect(redact("mytool --password -x")).toBe(
      "mytool --password [가림:secret-flag]",
    );
  });

  // Fix round 1: R1(리뷰, 컨트롤러 결정 — 지금 동작 유지) curl 문맥 없이 넓게 가리는 동작을
  // 의도한 동작으로 고정한다.
  it("Fix round 1 R1: curl 문맥 없는 docker run -u도 의도대로 가려진다", () => {
    expect(redact("docker run -u 1000:1000 img")).toBe(
      "docker run -u 1000:[가림:curl-auth-user] img",
    );
  });

  // Fix round 2(2차 보안 재점검): N1(ReDoS)·N2(헤더 줄바꿈 회귀)·N3(curl-auth-user 오탐)·
  // N4(남은 누수).
  it.each([
    [
      "N4 curl-auth-user: $(…) 꼬리(공백 있음)",
      "curl -u admin:$(echo fake) x",
      "fake",
      "curl-auth-user",
    ],
    [
      "N4 attached-password(mysql): $(…) 꼬리",
      "mysql -p$(echo fake) db",
      "fake",
      "attached-password",
    ],
    [
      "N4 attached-password(sshpass): $(…) 꼬리",
      "sshpass -p $(echo fake)",
      "fake",
      "attached-password",
    ],
    [
      "N4 secret-flag: ${…} 안 공백(앞쪽 조각)",
      "mytool --password ${PW:-fake pass}",
      "fake",
      "secret-flag",
    ],
    [
      "N4 secret-flag: ${…} 안 공백(뒤쪽 조각)",
      "mytool --password ${PW:-fake pass}",
      "pass}",
      "secret-flag",
    ],
    [
      "N4 curl-auth-user: 사용자·비밀번호 각각 인용",
      'curl -u "admin":"hunter2" x',
      "hunter2",
      "curl-auth-user",
    ],
    [
      "N4 secret-flag: 따옴표가 섞인 토큰(뒤쪽 조각)",
      "--password hun'ter 2'",
      "ter 2",
      "secret-flag",
    ],
    [
      "N4 auth-header: 대괄호+등호",
      'headers["Authorization"] = "Basic RkFLRTpGQUtF"',
      "RkFLRTpGQUtF",
      "auth-header",
    ],
    [
      "N2 auth-header: 콜론 뒤 줄바꿈",
      "Authorization:\n  Basic RkFLRTpGQUtF",
      "RkFLRTpGQUtF",
      "auth-header",
    ],
    [
      "N2 cookie: 콜론 뒤 줄바꿈",
      "Cookie:\nsid=FAKEcookie",
      "FAKEcookie",
      "cookie",
    ],
    [
      "N3 curl-auth-user: 붙여 써도 계속 가려짐(회귀 확인)",
      "curl -uadmin:fakeX1",
      "fakeX1",
      "curl-auth-user",
    ],
  ] as const)(
    "Fix round 2 가려야 함: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );

  // N3: curl-auth-user가 단어 중간의 `-u`까지 가리던 오탐을 고친다(플래그 앞은 줄 시작이거나
  // 공백일 때만).
  it.each([
    "docker pull ghcr.io/org/web-ui:latest",
    "docker run my-ubuntu:22.04 bash",
    "sed -n 1,20p src/file-utils.ts:12",
  ] as const)("Fix round 2 가리면 안 됨(N3): %s", (input) => {
    expect(redact(input)).toBe(input);
  });

  // Fix round 3: 보고서의 걱정거리 3곳 — curl-auth-user·attached-password(mysql·sshpass)의
  // 값 자리도 secret-flag와 같은 "따옴표 섞인 토큰" 갈래를 쓴다.
  it.each([
    [
      "curl-auth-user: 통째 인용 뒤 바로 붙은 글자",
      'curl -u "admin:hun"ter2 x',
      "ter2",
      "curl-auth-user",
    ],
    [
      "curl-auth-user: 안 감싼 값 속 인용",
      "curl -u admin:hun'ter 2' x",
      "ter 2",
      "curl-auth-user",
    ],
    [
      "attached-password(mysql): 안 감싼 값 속 인용",
      "mysql -phun'ter 2'",
      "ter 2",
      "attached-password",
    ],
    [
      "attached-password(sshpass): 안 감싼 값 속 인용",
      "sshpass -p hun'ter 2'",
      "ter 2",
      "attached-password",
    ],
  ] as const)(
    "Fix round 3 가려야 함: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );

  // Fix round 4(보안 재점검): L1 — 따옴표·`$(…)`·`${…}` 값 바로 뒤에 붙은 꼬리, 백슬래시로
  // 이스케이프한 따옴표. L2 — placeholder는 앞 조각이 아니라 값 전체로 판정한다.
  it.each([
    [
      "L1 curl-auth-user: 인용 비밀번호 뒤 꼬리",
      'curl -u admin:"hun"ter2 x',
      "ter2",
      "curl-auth-user",
    ],
    [
      "L1 secret-flag: 단일 인용 뒤 꼬리",
      "mytool --password 'hun'ter2 x",
      "ter2",
      "secret-flag",
    ],
    [
      "L1 attached-password(mysql): 이중 인용 뒤 꼬리",
      'mysql -p"hun"ter2 db',
      "ter2",
      "attached-password",
    ],
    [
      "L1 attached-password(sshpass): 단일 인용 뒤 꼬리",
      "sshpass -p 'hun'ter2 ssh",
      "ter2",
      "attached-password",
    ],
    [
      "L1 secret-flag: 백슬래시 따옴표",
      'mytool --password "hun\\"ter2" x',
      "ter2",
      "secret-flag",
    ],
    [
      "L1 curl-auth-user: 백슬래시 따옴표",
      'curl -u admin:"hun\\"ter2" x',
      "ter2",
      "curl-auth-user",
    ],
    [
      "L1 attached-password(mysql): 백슬래시 따옴표",
      'mysql -p"hun\\"ter2" db',
      "ter2",
      "attached-password",
    ],
    [
      "L1 secret-flag: $(…) 뒤 꼬리",
      "mytool --password $(echo fake)tail2",
      "tail2",
      "secret-flag",
    ],
    [
      "L1 secret-flag: ${…} 뒤 꼬리",
      "mytool --password ${PW:-fake}tail2",
      "tail2",
      "secret-flag",
    ],
    [
      "L1 curl-auth-user: $(…) 뒤 꼬리",
      "curl -u admin:$(echo fake)tail2",
      "tail2",
      "curl-auth-user",
    ],
    [
      "L1 attached-password(sshpass): $(…) 뒤 꼬리",
      "sshpass -p $(echo fake)tail2 ssh",
      "tail2",
      "attached-password",
    ],
    [
      "L1 curl-auth-user: 통째 인용 안의 다른 따옴표",
      'curl -u "admin:hun\'ter2" x',
      "ter2",
      "curl-auth-user",
    ],
    [
      "L1 curl-auth-user: 통째 인용이 안 닫힘",
      'curl -u "admin:hunter2',
      "hunter2",
      "curl-auth-user",
    ],
    [
      "L1 curl-auth-user: 통째 인용 안 백슬래시 따옴표",
      'curl -u "admin:hun\\"ter2" x',
      "ter2",
      "curl-auth-user",
    ],
    [
      "L2 secret-flag: ${VAR} 뒤 꼬리",
      "mytool --password ${PW}hunter2 x",
      "hunter2",
      "secret-flag",
    ],
    [
      "L2 secret-flag: $(cmd) 뒤 꼬리",
      "mytool --password $(cat)hunter2 x",
      "hunter2",
      "secret-flag",
    ],
    [
      'L2 secret-flag: "$VAR" 뒤 꼬리',
      'mytool --password "$PW"hunter2 x',
      "hunter2",
      "secret-flag",
    ],
    [
      "L2 attached-password(mysql): ${VAR} 뒤 꼬리",
      "mysql -p${PW}hunter2 db",
      "hunter2",
      "attached-password",
    ],
    [
      "L2 attached-password(sshpass): $(cmd) 뒤 꼬리",
      "sshpass -p $(cat)hunter2 ssh",
      "hunter2",
      "attached-password",
    ],
    [
      'L2 curl-auth-user: 통째 인용 "$VAR" 뒤 꼬리',
      'curl -u "admin:$VAR"hunter2 x',
      "hunter2",
      "curl-auth-user",
    ],
    [
      "L2 curl-auth-user: ${VAR} 뒤 꼬리",
      "curl -u admin:${PW}hunter2 x",
      "hunter2",
      "curl-auth-user",
    ],
  ] as const)(
    "Fix round 4 가려야 함: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );

  // Fix round 4: 꼬리를 먹더라도 값 뒤의 다음 인자(공백 뒤)는 남는다(말풍선 전체 가림은 반목표).
  it.each([
    [
      'mytool --password "hun\\"ter2" x',
      'mytool --password "[가림:secret-flag]" x',
    ],
    [
      "mytool --password 'hun'ter2 x",
      "mytool --password '[가림:secret-flag]' x",
    ],
    [
      "mytool --password $(echo fake)tail2 x",
      "mytool --password [가림:secret-flag] x",
    ],
    ['mysql -p"hun"ter2 db', 'mysql -p"[가림:attached-password]" db'],
    ['curl -u admin:"hun"ter2 x', 'curl -u admin:"[가림:curl-auth-user]" x'],
    ['curl -u "admin:hun\'ter2" x', 'curl -u "admin:[가림:curl-auth-user]" x'],
    [
      'curl -u "admin:$VAR"hunter2 x',
      'curl -u "admin:[가림:curl-auth-user]" x',
    ],
  ] as const)("Fix round 4 모양: %s", (input, expected) => {
    expect(redact(input)).toBe(expected);
  });

  // Fix round 4 L2: 값 전체가 placeholder일 때는 지금처럼 그대로 둔다(회귀 확인).
  it.each([
    'mytool --password "$PW"',
    "mytool --password ${VAR} x",
    "mytool --password $(cat) x",
    'mysql -p"$PW" db',
    "sshpass -p $(cat) ssh host",
    'curl -u "admin:$VAR" x',
    "curl -u admin:${PW} x",
  ] as const)("Fix round 4 가리면 안 됨(L2 회귀): %s", (input) => {
    expect(redact(input)).toBe(input);
  });

  // 최종 리뷰: mysql·sshpass의 `-p`는 소문자만 비밀번호다(`-P`는 mysql 포트·sshpass 프롬프트).
  // `-P`를 먹고 나면 뒤의 진짜 `-p<값>`이 새던 것, 한 명령 안 여러 `-p<값>`이 새던 것.
  it.each([
    ["mysql -h127.0.0.1 -P3306 -uroot -phunter2", "hunter2", "-P3306"],
    ["mysqldump -P3306 -phunter2 db", "hunter2", "-P3306"],
    ["sshpass -P assword: -p hunter2 ssh host", "hunter2", "-P assword:"],
    [
      "mysql -phunter2 -phunter3",
      "hunter3",
      "mysql -p[가림:attached-password]",
    ],
    [
      `mysql -e "${"x".repeat(250)}"; mysql -phunter2`,
      "hunter2",
      "mysql -p[가림:attached-password]",
    ],
    ["MYSQL -u root -pfakeX1", "fakeX1", "MYSQL -u root -p"],
    ["SSHPASS -p fakeX1", "fakeX1", "SSHPASS -p "],
    ["MariaDB-Dump -pfakeX1", "fakeX1", "MariaDB-Dump -p"],
  ] as const)("최종 리뷰 -p 소문자 가려야 함: %s", (input, forbidden, kept) => {
    const result = redact(input);
    expect(result).not.toContain(forbidden);
    expect(result).toContain("[가림:attached-password]");
    expect(result).toContain(kept);
  });

  it("최종 리뷰: 한 명령 안 -p<값> 두 개가 모두 가려진다", () => {
    expect(redact("mysql -phunter2 -phunter3")).toBe(
      "mysql -p[가림:attached-password] -p[가림:attached-password]",
    );
  });

  it.each([
    "mysql -P3306 db",
    "mysql -h db -P3306 -u root -p",
    "mysqldump -P 3306 db",
  ] as const)("최종 리뷰 가리면 안 됨(포트 -P): %s", (input) => {
    expect(redact(input)).toBe(input);
  });

  // 6단계 A2(설계 §2.3): 가리기 누수 넷 — 따옴표·$() 뒤 꼬리, 따옴표 플래그, 줄 맨 앞 -p.
  it.each([
    ['DB_PASSWORD="fake"pass9', ["fake", "pass9"]],
    ["API_TOKEN=$(cat t)tail7", ["tail7"]],
    ["mysql -u root '-phunter2'", ["hunter2"]],
    ['mysql -u root "-phunter2"', ["hunter2"]],
    ["-phunter2 mysql -u root", ["hunter2"]], // 줄 맨 앞 — mysql 문맥 규칙과 같은 조건
    // 검수 반영: 값 안의 `|`, 백틱 명령 치환 뒤 꼬리.
    ['echo "password=hunter|2x"', ["hunter", "2x"]],
    ["curl -d 'password=p|ssw0rd' https://x", ["ssw0rd"]],
    ["TOKEN=`cat t`tail7", ["tail7"]],
  ] as const)("A2 %s 의 비밀 조각을 가린다", (input, secrets) => {
    const out = redact(input);
    for (const s of secrets) expect(out).not.toContain(s);
  });

  // A2: 가린 모양은 기존 태그 그대로, 값 뒤의 다음 인자·명령은 남는다.
  it.each([
    ['DB_PASSWORD="fake"pass9', "DB_PASSWORD=[가림:secret-assignment]"],
    ["API_TOKEN=$(cat t)tail7", "API_TOKEN=[가림:secret-assignment]"],
    [
      "API_TOKEN=$(cat t)tail7; echo ok",
      "API_TOKEN=[가림:secret-assignment]; echo ok",
    ],
    // 검수 반영: `|`는 값 끝이 아니다(main 동작, S4 "애매하면 가린다") — 파이프 뒤까지 가린다.
    [
      'DB_PASSWORD="fake"pass9|grep x',
      "DB_PASSWORD=[가림:secret-assignment] x",
    ],
    ["TOKEN=`cat t`tail7 x", "TOKEN=[가림:secret-assignment] x"],
    ["TOKEN=${A B}tail7 x", "TOKEN=[가림:secret-assignment] x"],
    ["password=abc'd e'f g", "password=[가림:secret-assignment] g"],
    [
      "mysql -u root '-phunter2' db",
      "mysql -u root '-p[가림:attached-password]' db",
    ],
    [
      'mysql -u root "-phunter2" db',
      'mysql -u root "-p[가림:attached-password]" db',
    ],
    [
      "sshpass '-phunter2' ssh host",
      "sshpass '-p[가림:attached-password]' ssh host",
    ],
    ["-phunter2 mysql -u root", "-p[가림:attached-password] mysql -u root"],
    [
      "  -phunter2 mariadb -u root",
      "  -p[가림:attached-password] mariadb -u root",
    ],
    ["'-phunter2' mysql -u root", "'-p[가림:attached-password]' mysql -u root"],
    [
      "echo hi\n-phunter2 sshpass ssh host",
      "echo hi\n-p[가림:attached-password] sshpass ssh host",
    ],
  ] as const)("A2 모양: %s", (input, expected) => {
    expect(redact(input)).toBe(expected);
  });

  it("A2 일반 -p 포트 플래그는 그대로", () => {
    expect(redact("ssh -p 2222 host")).toContain("-p 2222");
  });

  // A2: 줄 맨 앞 -p는 같은 줄에 mysql·mariadb·sshpass가 있을 때만, 값 없는 따옴표 `-p`(비밀번호
  // 묻기)와 placeholder는 그대로.
  it.each([
    "ssh -p 2222 host",
    "-phunter2 ssh host",
    "-phunter2\nmysql -u root",
    "mysql -u root '-p' db",
    'mysql -u root "-p"',
    "mysql -u root '-p$PW' db",
    '-p"$PW" mysql -u root',
  ] as const)("A2 가리면 안 됨: %s", (input) => {
    expect(redact(input)).toBe(input);
  });

  it("redacts before truncating", () => {
    const s = "x".repeat(70) + " ghp_" + "a".repeat(36);
    expect(redactAndTruncate(s)).not.toMatch(/ghp_|aaaa/);
    expect(redactAndTruncate(s).length).toBeLessThanOrEqual(80);
  });

  // Critical(보안 재점검 1차): 보이지 않는 문자를 비밀값 패턴 한가운데 끼워 가리기 정규식의
  // 핵심어 매치를 끊던 문제 — 지우기는 가리기보다 먼저(redact()의 첫 단계)여야 한다.
  // String.fromCharCode로 문자를 만든다(소스에 `\u` 이스케이프를 그대로 쓰면 도구가 실제
  // 문자로 바꿔버린 적이 있어서, 코드로 만든다).
  it.each([
    [
      "secret-flag: --pass<ZWSP>word",
      "--pass" + String.fromCharCode(0x200b) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-assignment: tok<ZWSP>en=",
      "tok" + String.fromCharCode(0x200b) + "en=supersecret123",
      "supersecret123",
      "secret-assignment",
    ],
    [
      "github-token: ghp_<ZWSP>",
      "ghp_" + String.fromCharCode(0x200b) + "a".repeat(40),
      "a".repeat(40),
      "github-token",
    ],
    [
      "secret-flag: --pass<SOFT HYPHEN U+00AD>word",
      "--pass" + String.fromCharCode(0x00ad) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "gitlab-token: glpat-<WORD JOINER U+2060>",
      "glpat-" + String.fromCharCode(0x2060) + "abcdefghij1234567890",
      "abcdefghij1234567890",
      "gitlab-token",
    ],
  ] as const)(
    "Critical 보이지 않는 문자를 끼워도 가려진다: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );

  // Fix round 2(보안 재점검 2차, Ruling 3): 1차에서 넓힌 목록도 변형 선택자·U+061C·태그 문자·
  // 한글 채움·C0 제어 등으로 같은 수법(핵심어 사이에 끼워 가리기를 피하고 화면엔 안 보임)을 또
  // 쓸 수 있었다. String.fromCodePoint로 문자를 만든다(BMP·보충 평면 모두 — 소스에 `\u` 이스케이프를
  // 그대로 쓰면 도구가 실제 문자로 바꿔 버린 적이 있어서, 코드로 만든다).
  it.each([
    [
      "secret-flag: --pass<변형 선택자 U+FE00>word",
      "--pass" + String.fromCodePoint(0xfe00) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "github-token: ghp_<변형 선택자 U+FE0F>",
      "ghp_" + String.fromCodePoint(0xfe0f) + "a".repeat(40),
      "a".repeat(40),
      "github-token",
    ],
    [
      "secret-assignment: tok<아랍 문자 표시 U+061C>en=",
      "tok" + String.fromCodePoint(0x061c) + "en=supersecret123",
      "supersecret123",
      "secret-assignment",
    ],
    [
      "secret-flag: --pass<태그 문자 U+E0041>word",
      "--pass" + String.fromCodePoint(0xe0041) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<한글 채움 U+3164>word",
      "--pass" + String.fromCodePoint(0x3164) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<ESC U+001B>word",
      "--pass" + String.fromCodePoint(0x001b) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
  ] as const)(
    "Fix round 2 보이지 않는 문자를 끼워도 가려진다: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );

  // Fix round 2: 정상적인 이모지·한글·탭·줄바꿈은 그대로 남아야 한다(변형 선택자는 이모지 모양을
  // 바꾸는 정상적인 쓰임이 있고, 키캡 이모지는 숫자/#/* 뒤에 와도 지우면 안 된다).
  it.each([
    ["피부색 변경자", String.fromCodePoint(0x1f44d, 0x1f3fd)],
    ["변형 선택자로 색 채운 하트", String.fromCodePoint(0x2764, 0xfe0f)],
    ["키캡 이모지(숫자)", String.fromCodePoint(0x31, 0xfe0f, 0x20e3)],
    ["키캡 이모지(#)", String.fromCodePoint(0x23, 0xfe0f, 0x20e3)],
    ["평범한 한글", "한글 테스트"],
    ["탭·줄바꿈 있는 글", "a\tb\nc"],
  ] as const)("Fix round 2 그대로 남아야 함: %s", (_label, input) => {
    expect(redact(input)).toBe(input);
  });

  // Fix round 3(성능 재점검, 작음): 변형 선택자 지우기를 글자 단위 반복에서 정규식 하나로
  // 바꾼다. 연속된 변형 선택자 구간 전체가 한 번에 지워지는지 확인한다(반복 버전은 바로
  // 앞 글자만 보고 판단해 구간의 두 번째 글자부터는 남기는 버그가 있었다).
  it("Fix round 3 연속된 변형 선택자 구간 전체가 한 번에 지워진다", () => {
    const input = "a" + String.fromCodePoint(0xfe00, 0xfe01) + "b";
    expect(redact(input)).toBe("ab");
  });

  // Fix round 4(보안 재점검, Low): \p{Cf}는 배정된 문자만 맞아서 화면 폭 0인 기본 무시
  // 문자 중 일부(미배정 태그 칸·몽골 변형 선택자·미배정 자리)가 빠졌다. String.fromCodePoint로
  // 문자를 만든다(소스에 `\u` 이스케이프를 그대로 쓰면 도구가 실제 문자로 바꿔 버린 적이
  // 있어서, 코드로 만든다).
  it.each([
    [
      "secret-flag: --pass<몽골 변형 선택자 U+180B>word",
      "--pass" + String.fromCodePoint(0x180b) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<몽골 변형 선택자 U+180F>word",
      "--pass" + String.fromCodePoint(0x180f) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<미배정 U+2065>word",
      "--pass" + String.fromCodePoint(0x2065) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<미배정 U+FFF0>word",
      "--pass" + String.fromCodePoint(0xfff0) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<미배정 태그 칸 U+E0080>word",
      "--pass" + String.fromCodePoint(0xe0080) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
    [
      "secret-flag: --pass<미배정 태그 칸 U+E0FFF>word",
      "--pass" + String.fromCodePoint(0xe0fff) + "word hunter2",
      "hunter2",
      "secret-flag",
    ],
  ] as const)(
    "Fix round 4 보이지 않는 문자를 끼워도 가려진다: %s",
    (_label, input, forbidden, tagName) => {
      const result = redact(input);
      expect(result).not.toContain(forbidden);
      expect(result).toContain(`[가림:${tagName}]`);
    },
  );
});

describe("redactAndTruncate", () => {
  // Task2(3단계): 글 방향 제어 문자(U+202A–202E, U+2066–2069)와 눈에 안 보이는 서식 문자
  // (U+200B–200F, U+FEFF)는 가리기 다음·자르기 전에 지운다 — 말풍선 표시 방향을 속이지 못하게.
  it.each([
    ["RLO(U+202E)", "abc\u202edef", "abcdef"],
    ["LRI/PDI(U+2066/U+2069)", "a\u2066b\u2069", "ab"],
    ["BOM/ZWSP(U+FEFF/U+200B)", "\ufeffx\u200bz", "xz"],
  ] as const)(
    "Task2 글 방향·서식 제어 문자를 지운다: %s",
    (_label, input, expected) => {
      expect(redactAndTruncate(input)).toBe(expected);
    },
  );

  it("Task2 평범한 한글·이모지는 그대로 남는다", () => {
    expect(redactAndTruncate("안녕 🙂 반가워요")).toBe("안녕 🙂 반가워요");
  });

  it("Task2 제어 문자로 길이 80을 넘기던 입력이 지운 뒤 기준으로 잘린다(안 잘림)", () => {
    const s = "x".repeat(75) + "\u200b".repeat(10); // 원문 85자, 지우면 75자
    const result = redactAndTruncate(s);
    expect(result).toBe("x".repeat(75));
    expect(result.endsWith("…")).toBe(false);
  });

  it("Task2 제어 문자를 지운 뒤에도 길면 80자로 잘린다", () => {
    const s = "x".repeat(100) + "\u202e".repeat(10); // 지워도 100자 > 80
    const result = redactAndTruncate(s);
    expect(result.length).toBe(80);
    expect(result.endsWith("…")).toBe(true);
  });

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

  // Ruling 20: 이 테스트는 재앙적 되짚기(수 초 이상)를 잡으려는 것이다. 고정 100ms만으로는 turbo
  // 동시 부하에서 기계가 통째로 느려질 때 정상 입력도 넘었다(부하 아래 103~146ms). 그래서 상한을
  // "같은 회차에 같은 입력으로 잰 선형 기준 작업 × LINEAR_FACTOR"까지 늘려 준다(바닥은 100ms).
  // 기준은 모든 글자를 바꾸는 단일 문자 클래스 치환이라 되짚기가 없고 길이에 선형이다.
  // 가리기/기준 배수(입력별 최댓값): 단독 실행 3.6~4.3배, CPU 부하 12개 아래 13~16배(부하가
  // 가리기 쪽을 더 늦춘다). K=50은 부하 최댓값의 약 3배 여유다. 재앙적 되짚기는 수 초 이상이라
  // 어느 상한도 넘는다(일부러 넣은 `(a+)+$` 사본으로 실패 확인).
  const LINEAR_FACTOR = 50;
  const linearBaseline = (s: string): number =>
    s.replace(/[\s\S]/g, "x").length;

  // 입력 하나하나의 판정과 별개로, 1Mi 입력까지 4번씩 도는 테스트 전체는
  // turbo 동시 부하에서 기본 5초를 넘길 수 있어 전체 시간 제한만 늘린다.
  it(
    "stays linear for adversarial 200,000-char-ish inputs (under max(100ms, K x linear baseline))",
    { timeout: 60_000 },
    () => {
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
        // Task4: 새 규칙마다 적대적 입력(약 20만 자).
        "curl -u *25000": "curl -u ".repeat(25000),
        "Authorization: *13334": "Authorization: ".repeat(13334),
        "Cookie: *25000": "Cookie: ".repeat(25000),
        "glpat-a*28572": "glpat-a".repeat(28572),
        "npm_a*40000": "npm_a".repeat(40000),
        "--password *18182": "--password ".repeat(18182),
        "mysql -p*25000": "mysql -p".repeat(25000),
        "sshpass -p *16667": "sshpass -p ".repeat(16667),
        // Fix round 1 F1(ReDoS 재현): 앞 따옴표 + 긴 공백(20만 자) + 꼬리. auth-header·cookie는
        // `\s*`와 값 클래스가 둘 다 공백을 받아서 재앙적이었던 자리(고친 뒤 재확인), 나머지는
        // "같은 꼴"로 한 번씩 더 눌러 본다(구조적으로 공백·값 클래스가 안 겹쳐 애초에 안전).
        'F1 auth-header "+공백20만+꼬리':
          '"Authorization:' + " ".repeat(200000) + " 실행 중",
        'F1 cookie "+공백20만+꼬리':
          '"Cookie:' + " ".repeat(200000) + " 실행 중",
        "F1 재확인 curl-auth-user 공백20만":
          "curl -u" + " ".repeat(200000) + " 실행 중",
        "F1 재확인 secret-flag 공백20만":
          "--password" + " ".repeat(200000) + "실행중",
        "F1 재확인 attached-password(mysql) 공백20만":
          "mysql" + " ".repeat(200000) + "-px",
        "F1 재확인 attached-password(sshpass) 공백20만":
          "sshpass" + " ".repeat(200000) + "-p x",
        // Fix round 2 N1(ReDoS 재현, 닫는 `)`를 요구하던 자리): 플래그마다 "$(" 뒤에 닫는 글자가
        // 한 번도 안 나오는 적대적 입력. 고친 뒤에는 첫 매치가 줄 끝까지 통째로 먹어 선형이다.
        "N1 --token=$( *18181": "--token=$( ".repeat(18181),
        "N1 --password $(*15384": "--password $(".repeat(15384),
        // N1 재확인: 같은 꼴(괄호 대신 중괄호)도 눌러 본다.
        "N1 --password ${*22222": "--password ${".repeat(22222),
        // N1 재확인: curl-auth-user·attached-password에도 같은 "$(" 꼬리를 추가했으니 재확인.
        "N1 -u a:$(*28571": "-u a:$(".repeat(28571),
        "N1 mysql -p$(*22222": "mysql -p$(".repeat(22222),
        "N1 sshpass -p$(*20000": "sshpass -p$(".repeat(20000),
        // Fix round 2 N4(혼합 인용 갈래) 성능: 여는 글자(`'`·`"`)만 반복되는 적대적 입력.
        "N4 secret-flag --password '*16666": "--password '".repeat(16666),
        'N4 secret-flag --password "*16666': '--password "'.repeat(16666),
        // Fix round 3: curl-auth-user·attached-password에도 같은 혼합 인용 갈래를 추가했으니
        // 같은 꼴로 재확인.
        "Fix3 curl-auth-user -u a:'*33333": "-u a:'".repeat(33333),
        'Fix3 curl-auth-user -u a:"*33333': '-u a:"'.repeat(33333),
        "Fix3 attached-password mysql -p'*22222": "mysql -p'".repeat(22222),
        'Fix3 attached-password mysql -p"*22222': 'mysql -p"'.repeat(22222),
        "Fix3 attached-password sshpass -p'*18181": "sshpass -p'".repeat(18181),
        'Fix3 attached-password sshpass -p"*18181': 'sshpass -p"'.repeat(18181),
        // Fix round 4: 인용·`$(…)` 뒤 꼬리(`MIXED_VALUE_SOURCE` 덧붙임)·백슬래시 이스케이프·
        // 통째 인용 갈래(닫는 따옴표 선택)를 같은 꼴로 누른다.
        'Fix4 curl-auth-user -u "a:"*16667': 'curl -u "a:"'.repeat(16667),
        "Fix4 curl-auth-user -u 'a:$(*15385": "curl -u 'a:$(".repeat(15385),
        'Fix4 secret-flag --password "x"*14286': '--password "x"'.repeat(14286),
        'Fix4 secret-flag --password \\"*15385': '--password \\"'.repeat(15385),
        "Fix4 secret-flag $(x)+a'*100000":
          "--password $(x)" + "a'".repeat(100000),
        "Fix4 attached-password mysql -p'\"*20000": "mysql -p'\"".repeat(20000),
        "Fix4 attached-password sshpass -p a'*15385": "sshpass -p a'".repeat(
          15385,
        ),
        // 최종 리뷰: `-p`는 소문자만 — 포트 `-P` 반복 뒤 진짜 `-p`, 한 줄 안 여러 `-p<값>`.
        "Final mysql -P3306 *28571+-phunter2":
          "mysql " + "-P3306 ".repeat(28571) + "-phunter2",
        "Final mysql+ -px*50000": "mysql" + " -px".repeat(50000),
        "Final sshpass -P x *40000+-p hunter2":
          "sshpass " + "-P x ".repeat(40000) + "-p hunter2",
        "Final mysql -P3306 *15385": "mysql -P3306 ".repeat(15385),
        // 6단계 A2: 인용·`$(…)` 뒤 꼬리, 따옴표 플래그, 줄 맨 앞 `-p`(같은 줄 명령 찾기).
        'A2 DB_PASSWORD="x"*13334': 'DB_PASSWORD="x"'.repeat(13334),
        'A2 TOKEN=a"*25000': 'TOKEN=a"'.repeat(25000),
        "A2 TOKEN=$(*25000": "TOKEN=$(".repeat(25000),
        "A2 TOKEN=$( *22222": "TOKEN=$( ".repeat(22222),
        "A2 TOKEN=${*25000": "TOKEN=${".repeat(25000),
        "A2 TOKEN=`*25000": "TOKEN=`".repeat(25000),
        "A2 TOKEN=a`*25000": "TOKEN=a`".repeat(25000),
        "A2 mysql '-p*22222": "mysql '-p".repeat(22222),
        'A2 mysql "-p\\*18182': 'mysql "-p\\'.repeat(18182),
        "A2 sshpass '-p *16667": "sshpass '-p ".repeat(16667),
        "A2 -px mysql\\n*20000": "-px mysql\n".repeat(20000),
        "A2 -p+x*200000": "-p" + "x".repeat(200000),
        "A2 \\n-p*66666": "\n-p".repeat(66666),
        "A2 \\n-px*50000+mysql": "\n-px".repeat(50000) + " mysql",
        "A2 공백20만+-px mysql": " ".repeat(200000) + "-px mysql",
        // A2 수정 1차: 홀로 선 CR·U+2028·U+2029 뒤 `-p` 반복(줄 시작 정의와 앞보기 범위가 어긋나
        // 제곱 시간이 나던 자리). 보이지 않는 글자는 코드로 만든다.
        "A2 CR-px*50000": (String.fromCharCode(0x0d) + "-px").repeat(50000),
        "A2 CR -p*50000": (String.fromCharCode(0x0d) + " -p").repeat(50000),
        "A2 U+2028-px*50000": (String.fromCharCode(0x2028) + "-px").repeat(
          50000,
        ),
        "A2 U+2029-px*50000": (String.fromCharCode(0x2029) + "-px").repeat(
          50000,
        ),
        // Task2: 지우는 정규식도 단일 문자 클래스라 선형이어야 한다 — 글 방향·서식 제어 문자
        // 20만 개짜리 적대적 입력.
        "Task2 U+202E*200000": "\u202e".repeat(200000),
        "Task2 U+200B*200000": "\u200b".repeat(200000),
        // Fix round 2 성능 재확인용 1Mi 입력.
        "Fix2 ZWSP*1Mi": String.fromCodePoint(0x200b).repeat(1048576),
        "Fix2 a+FE00*1Mi":
          "a".repeat(1048576 / 2) +
          String.fromCodePoint(0xfe00).repeat(1048576 / 2),
      };
      let worst = { label: "", ms: 0 };
      for (const [label, input] of Object.entries(inputs)) {
        redactAndTruncate(input); // JIT 예열(첫 실행 비용이 측정에 섞이지 않게)
        linearBaseline(input);
        // F3: 환경 잡음(GC·스케줄링 등)으로 가끔 한 번 튀는 측정이 실패를 만들던 것을 막기 위해
        // 3회 재서 최소값으로 판정한다. 기준 작업도 같은 회차에 번갈아 재서 같은 부하를 받게 한다.
        let best = Infinity;
        let base = Infinity;
        for (let i = 0; i < 3; i++) {
          const baseStart = performance.now();
          linearBaseline(input);
          base = Math.min(base, performance.now() - baseStart);
          const start = performance.now();
          redactAndTruncate(input);
          best = Math.min(best, performance.now() - start);
        }
        if (best > worst.ms) {
          worst = { label, ms: best };
        }
        const limit = Math.max(100, base * LINEAR_FACTOR);
        expect(
          best,
          `${label}: ${best.toFixed(2)}ms (선형 기준 ${base.toFixed(2)}ms, 상한 ${limit.toFixed(0)}ms)`,
        ).toBeLessThan(limit);
      }
      // 가장 느린 입력을 리포트에 적기 위해 테스트 출력에 남긴다.
      console.log(
        "가장 느린 적대적 입력:",
        worst.label,
        worst.ms.toFixed(2) + "ms",
      );
    },
  );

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
