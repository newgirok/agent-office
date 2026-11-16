/**
 * 비밀값 가리기 — 설계 §4.5.
 *
 * 정규식은 gitleaks(MIT, v8.30.1) 규칙(config/gitleaks.toml,
 * https://raw.githubusercontent.com/gitleaks/gitleaks/v8.30.1/config/gitleaks.toml)에서
 * 옮겼다. Go RE2 문법(`(?-i:…)`·`(?i)`)은 JS로 풀어 쓰고, 길이는 설계 문서·작업 지시에 따라
 * 느슨하게(최소 길이만 확인) 두어 실제 토큰 형식이 조금 달라도 가려지게 했다.
 * 모든 정규식은 `g` 플래그를 쓰고, 중첩 수량자 없이 쓴다. 값 부분은 단일 문자 클래스
 * 수량자(상한 없는 `+`·`*`도 포함)만 써서 선형으로 끝나게 하고, 접두사가 흔한 단어와
 * 겹치지 않는 규칙(GitHub·Slack·AWS·Google·JWT)은 앞뒤 `\b`를 모두 없앤다 — `\b`는 "단어
 * 문자 ↔ 비단어 문자" 전환만 보므로 `_`·숫자에 바로 붙은 토큰은 원래 못 잡았다.
 * `sk-`·`sk_`·`rk_`처럼 흔한 단어 일부와 겹치는 접두사만 `(?<![A-Za-z0-9])`로 좁혀서 쓴다.
 * `secret-assignment`는 핵심어 앞뒤에 다른 글자가 붙는 이름(`DB_PASSWORD` 등)까지 잡아야 해서
 * 정규식 대신 `redactSecretAssignment`로 직접 문자열을 훑는다 — 핵심어를 먼저 찾고(리터럴
 * 교대라 선형) 찾은 자리에서만 앞뒤로 상한 있게 수동으로 살펴 재앙적 백트래킹을 원천적으로 없앤다.
 * 값에 닫는 따옴표가 없으면(글이 중간에 끊긴 경우) 그 줄 끝까지(줄바꿈 전까지, 없으면 문자열
 * 끝까지) 통째로 가린다 — 공백에서 멈추면 "비밀번호 뒤에 공백 섞인 글"이 남는다.
 * `url-credentials`는 스킴을 목록으로 좁히지 않고 일반 규칙을 쓴다: 스킴은 영숫자·`+`·`.`·`-`
 * 글자가 막 시작하는 자리에서만 시도하고(`(?<![A-Za-z])`로 그 앞이 영문자가 아님을 확인 — 숫자·
 * `.`·`-`·`+`는 스킴 글자로도 쓰이지만 스킴의 "시작"은 항상 영문자이므로(RFC 3986) 앞이 영문자가
 * 아니기만 하면 된다. 앞을 `[A-Za-z0-9+.-]`까지 막으면 `1.https://…`·`-https://…`처럼 숫자·
 * `.`·`-`·`+`가 스킴 앞에 바로 붙는 입력에서 스킴 자체가 시작을 못 해 비밀번호가 가려지지 않는
 * 회귀가 생긴다), 비밀번호 쪽은 글자 하나씩 "다음이 `://`로 시작하지 않는지"만 보고 먹다가 다음 스킴의
 * `://`를 만나면 멈춘다(`(?:(?!:\/\/)[^\s@'"\`])*`) — 그래서 스킴이 반복되는 적대적 입력에서도
 * 한 자리에서 되짚는 범위가 다음 `://`까지로 짧게 끊겨 선형이다.
 *
 * 6단계 A2(가리기 누수 넷) 뒤 가려짐 / 안 가려짐:
 *   가려짐    `DB_PASSWORD="fake"pass9`·`API_TOKEN=$(cat t)tail7`·``TOKEN=`cat t`tail7`` — 대입 값 끝은
 *             다음 공백·`;`·`&`(`|`는 값 끝이 아님 — `password=p|ssw0rd`도 통째로), 인용·백틱·`$(…)`·`${…}`
 *             안은 건너뛰고 그 뒤에 붙은 꼬리까지 값
 *   가려짐    `mysql -u root '-phunter2'`·`"-phunter2"` — 따옴표로 감싼 `-p<값>`(mysql·mariadb·sshpass 뒤)
 *   가려짐    `-phunter2 mysql -u root` — 줄 맨 앞 `-p<값>`, 같은 줄에 mysql·mariadb·sshpass가 있을 때만
 *   안 가려짐 `ssh -p 2222 host`(값이 붙지 않은 `-p`·문맥 밖), `-phunter2 ssh host`(같은 줄에 명령 없음),
 *             `mysql '-p'`(값 없는 비밀번호 묻기), `'-p$PW'`(placeholder)
 *   남는 누수 `sshpass '-p' hunter2 ssh host`(따옴표 안 빈 `-p` + 공백 뒤 값), 줄 맨 앞
 *             `-p hunter2 sshpass …`(공백 뒤 값 — 줄 맨 앞은 붙은 값만 본다), 줄 이어 쓰기
 *             (`mysql -u root \` 다음 줄의 `-phunter2` — 같은 줄 조건 밖), 홀로 선 `\r`·U+2028·U+2029
 *             뒤의 `-p<값>`(줄은 위 mysql 규칙처럼 `\n`으로만 나눈다).
 *             대입 값(`scanValueEnd`는 셸을 다 풀지 않는다): 따옴표 밖 `&`·`;` 뒤 조각
 *             (`PASSWORD=abc&def9` → `&def9`), `$()` 안 인용 속 `)`(`TOKEN=$(echo "x)y z")rest7` →
 *             ` z")rest7`), 중첩 `$()`(`DB_PASSWORD=$(echo $(cat x) y)tail7` → ` y)tail7`), 따옴표 안
 *             `\"` 뒤(`password="a\"b c"` → ` c"`), 백슬래시로 이은 공백(`PASSWORD=abc\ def9` → ` def9`)
 *   과잉 가림 대입 값 꼬리가 공백까지라 `{"password":"x","user":"bob"}`는 `{"password":[가림]`이 된다.
 *             값 뒤의 닫는 따옴표도 새 인용 시작으로 읽혀 `"api_key=\w+" 찾는 중`은
 *             `"api_key=[가림]`(뒤 글 사라짐), `echo "api_key=abc" > .env; echo done`은 뒤가 모두 사라진다
 *             (비밀은 안 샌다 — 받아들인 쪽)
 *   빈 일치  `replaceMatches`·`maskAttachedP`는 빈 일치면 한 칸 전진한다(지금 정규식은 빈 일치가 없다)
 */

export const BUBBLE_MAX = 80;

type Rule = {
  readonly name: string;
  readonly regex?: RegExp;
  /** 기본은 일치한 전체를 `[가림:<name>]`로 바꾼다. 일부 규칙만 앞부분(스킴·이름)을 남긴다. */
  readonly replace?: (...match: string[]) => string;
  /**
   * `regex`로는 선형 성능을 보장하기 어려운 규칙(secret-assignment)이나 `exec` 반복이 더 빠른
   * 규칙(curl-auth-user, Perf fix)만 직접 문자열을 훑는다.
   */
  readonly apply?: (text: string) => string;
};

const tag = (name: string): string => `[가림:${name}]`;

const REDACTED_TAG_RE = /^\[가림:[a-z-]+\]$/;

/** 값 전체가 이미 다른 규칙이 남긴 `[가림:...]` 꼴이면(따옴표로 감쌌어도) 다시 안 가린다. */
function isAlreadyRedacted(value: string): boolean {
  const inner =
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
      ? value.slice(1, -1)
      : value;
  return REDACTED_TAG_RE.test(inner);
}

// secret-assignment 전용: 핵심어 앞뒤에 영숫자·`_`·`-`가 붙은 이름(`DB_PASSWORD` 등)까지 허용해야
// 하는데, `접두사{0,N}핵심어` 꼴 정규식은 구분자가 하나도 없는 긴 문자열(`"DB_PASSWORD".repeat(2만)`)
// 에서 매 위치마다 접두사 길이 N+1가지 × 핵심어 개수를 되짚어 재앙적으로 느려진다(측정상 수십ms).
// 그래서 핵심어만 먼저 접두사 없이 찾고(리터럴 교대라 선형), 찾은 자리에서만 앞뒤로 상한(아래
// `AFFIX_MAX`) 안에서만 수동으로 훑는다 — 정규식 백트래킹을 전혀 쓰지 않아 입력 길이에 선형이다.
const SECRET_KEYWORD_RE =
  /password|passwd|pwd|token|secret|api[_-]?key|access[_-]?key|client[_-]?secret|private[_-]?key/gi;
// 핵심어 앞뒤에 붙는 접두사·접미사 상한. 64자면 `TOKEN_FOR_DEPLOYMENT_PRODUCTION_ENV` 같은
// 긴 환경 변수 이름도 전부 담긴다(수동 스캔이라 상한을 올려도 입력 길이에는 선형).
const AFFIX_MAX = 64;

// 뒤쪽(접미사) 탐색은 `sticky`(`y`) 정규식으로 한다 — `lastIndex` 위치에서만 매치를 시도하므로
// 백트래킹이 없고, 상한 있는 문자 클래스 하나짜리라 V8이 글자 하나씩 수동 반복문보다 빠르게
// 처리한다(실측: `"DB_PASSWORD".repeat(2만)`에서 눈에 띄게 더 빠름).
const AFFIX_FORWARD_RE = new RegExp(`[A-Za-z0-9_-]{0,${AFFIX_MAX}}`, "y");

// 문자 코드로 직접 비교한다 — 한 글자씩 정규식 `.test()`를 부르면(수만 번 반복될 수 있어) 호출
// 오버헤드가 쌓여 느려진다(측정상 20만 글자에서 수십ms 차이).
// `charCodeAt`은 범위 밖 인덱스에서 `NaN`을 주는데, 아래 비교는 전부 `NaN`에서 자연히
// `false`가 되므로 따로 범위를 검사하지 않는다.
function isAffixCode(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 95 || // _
    code === 45 // -
  );
}

const CODE_SPACE = 0x20,
  CODE_TAB = 0x09,
  CODE_LF = 0x0a,
  CODE_CR = 0x0d,
  CODE_AMP = 0x26,
  CODE_SEMI = 0x3b,
  CODE_DQUOTE = 0x22,
  CODE_SQUOTE = 0x27,
  CODE_EQ = 0x3d,
  CODE_COLON = 0x3a,
  CODE_QMARK = 0x3f,
  CODE_GT = 0x3e,
  CODE_BACKTICK = 0x60,
  CODE_DOLLAR = 0x24,
  CODE_LPAREN = 0x28,
  CODE_RPAREN = 0x29,
  CODE_LBRACE = 0x7b,
  CODE_RBRACE = 0x7d;

// 구분자 앞뒤의 "빈 자리"는 줄바꿈도 포함한다 — `password=`로 줄이 끝나고 다음 줄에 값이
// 오는 경우도 값을 찾아 가린다.
function isBlankCode(code: number): boolean {
  return (
    code === CODE_SPACE ||
    code === CODE_TAB ||
    code === CODE_LF ||
    code === CODE_CR
  );
}

/** 이름 뒤 구분자의 첫 글자가 될 수 있는가(따옴표·공백·`=`·`:`·`?`). */
function isSeparatorStartCode(code: number): boolean {
  return (
    code === CODE_DQUOTE ||
    code === CODE_SQUOTE ||
    code === CODE_EQ ||
    code === CODE_COLON ||
    code === CODE_QMARK ||
    isBlankCode(code)
  );
}

/** `$(`·`${` 다음 자리부터 닫는 글자(`close`)를 찾아 그 다음 자리를 준다 — 없으면 줄 끝까지. */
function scanDollarEnd(text: string, start: number, close: number): number {
  let j = start;
  while (j < text.length) {
    const c = text.charCodeAt(j);
    if (c === close) {
      return j + 1;
    }
    if (c === CODE_LF || c === CODE_CR) {
      break;
    }
    j++;
  }
  return j;
}

/**
 * 6단계 A2: 값 하나(셸 낱말 하나)의 끝 — 공백·탭·줄바꿈·`&`·`;`를 만나거나 문자열이 끝날
 * 때까지(상한 없음, `|`는 값 끝이 아니다 — main 동작, "애매하면 가린다"). 그 사이의 인용
 * (`"…"`·`'…'`)·백틱 명령 치환(`` `…` ``)·`$(…)`·`${…}`는 안의 공백까지 한 덩이로 건너뛰고 그 뒤에
 * 바로 붙은 꼬리(`"fake"pass9`·`$(cat t)tail7`)도 값에 넣는다. 인용·백틱이 안 닫히면 줄 끝까지
 * (N-1 3회차와 같은 원칙), `$(`·`${`가 안 닫히면 줄 끝까지. 커서가 앞으로만 가서 선형이다 — 닫는
 * 글자 찾기(`indexOf`)가 끝까지 못 찾는 일은 따옴표·백틱 종류마다 한 번뿐이다(못 찾았다면 그
 * 뒤로 그 글자가 없으므로 다시 열릴 수 없다).
 */
function scanValueEnd(text: string, start: number): number {
  let j = start;
  while (j < text.length) {
    const c = text.charCodeAt(j);
    if (
      c === CODE_SPACE ||
      c === CODE_TAB ||
      c === CODE_LF ||
      c === CODE_CR ||
      c === CODE_AMP ||
      c === CODE_SEMI
    ) {
      break;
    }
    if (c === CODE_DQUOTE || c === CODE_SQUOTE || c === CODE_BACKTICK) {
      const close = text.indexOf(String.fromCharCode(c), j + 1);
      if (close === -1) {
        return scanToLineEnd(text, j);
      }
      j = close + 1;
    } else if (c === CODE_DOLLAR && text.charCodeAt(j + 1) === CODE_LPAREN) {
      j = scanDollarEnd(text, j + 2, CODE_RPAREN);
    } else if (c === CODE_DOLLAR && text.charCodeAt(j + 1) === CODE_LBRACE) {
      j = scanDollarEnd(text, j + 2, CODE_RBRACE);
    } else {
      j++;
    }
  }
  return j;
}

/** 줄바꿈을 만나거나 문자열이 끝날 때까지 값의 끝을 찾는다(닫는 따옴표가 없을 때만 쓴다). */
function scanToLineEnd(text: string, start: number): number {
  let j = start;
  while (j < text.length) {
    const c = text.charCodeAt(j);
    if (c === CODE_LF || c === CODE_CR) {
      break;
    }
    j++;
  }
  return j;
}

function redactSecretAssignment(text: string): string {
  let result = "";
  let cursor = 0;
  for (const m of text.matchAll(SECRET_KEYWORD_RE)) {
    const kwStart = m.index;
    const kwEnd = kwStart + m[0].length;
    if (kwStart < cursor) {
      continue; // 이미 처리한 구간과 겹치면 건너뛴다.
    }
    // Perf fix: 핵심어 바로 뒤가 접미사 글자도, 구분자가 될 수 있는 글자도 아니면(예: 이미 가린
    // `[가림:attached-password]`의 `]`) 접미사 탐색을 해도 길이 0이고 아래 `peek` 검사에서 어차피
    // 건너뛴다 — 정규식을 돌리기 전에 미리 건너뛴다(결과는 같다).
    const afterKeyword = text.charCodeAt(kwEnd);
    if (!isAffixCode(afterKeyword) && !isSeparatorStartCode(afterKeyword)) {
      continue;
    }

    AFFIX_FORWARD_RE.lastIndex = kwEnd;
    const forwardMatch = AFFIX_FORWARD_RE.exec(text);
    const nameEnd = kwEnd + (forwardMatch ? forwardMatch[0].length : 0);

    // 뒤이어 구분자가 될 수 있는 글자(따옴표·공백·`=`·`:`·`?`)가 하나도 없으면 애초에 구분자를
    // 못 찾는다 — 이 경우 접두사 역탐색(앞으로 최대 `AFFIX_MAX`자)까지 할 필요가 없다.
    // `"DB_PASSWORD".repeat(2만)`처럼 구분자가 전혀 없는 긴 글에서 이 조기 종료가 매 일치마다
    // 역탐색 비용을 없애 준다. `?`는 `PASSWORD?=hunter2`처럼 공백 없이 `?=`가 바로 붙는 꼴 때문.
    if (!isSeparatorStartCode(text.charCodeAt(nameEnd))) {
      continue;
    }

    let nameStart = kwStart;
    while (
      nameStart > cursor &&
      kwStart - nameStart < AFFIX_MAX &&
      isAffixCode(text.charCodeAt(nameStart - 1))
    ) {
      nameStart--;
    }

    // 구분자: ["']? \s* (= · : · == · === · := · ?= · => · =:) \s*
    // (`{"password":"x"}` JSON, `DB_PASSWORD := hunter2`(Makefile·Go), `PASSWORD ?= hunter2`
    // (Makefile), `'password' => 'hunter2'`(PHP·Ruby), `password=: hunter2`,
    // `password === 'hunter2'`·`password == "hunter2"`까지 잡는다.)
    let i = nameEnd;
    const code = text.charCodeAt(i);
    if (code === CODE_DQUOTE || code === CODE_SQUOTE) {
      i++;
    }
    while (isBlankCode(text.charCodeAt(i))) {
      i++;
    }
    // 문자 코드 두 개를 직접 비교한다 — `text.slice()`로 2자를 떼어 문자열 비교하면 매번
    // 작은 문자열을 새로 만들어야 해서, 구분자 없는 글이 아주 길 때(예: `"DB_PASSWORD"`
    // 반복) 전체 성능에 눈에 띄게 더해진다.
    const c0 = text.charCodeAt(i);
    const c1 = text.charCodeAt(i + 1);
    if (
      (c0 === CODE_COLON && c1 === CODE_EQ) || // :=
      (c0 === CODE_QMARK && c1 === CODE_EQ) || // ?=
      (c0 === CODE_EQ && c1 === CODE_GT) || // =>
      (c0 === CODE_EQ && c1 === CODE_COLON) // =:
    ) {
      i += 2;
    } else if (c0 === CODE_EQ) {
      i += 1;
      // `==`·`===`처럼 `=`가 이어지면 전부 구분자의 일부로 본다.
      while (text.charCodeAt(i) === CODE_EQ) {
        i++;
      }
    } else if (c0 === CODE_COLON) {
      i += 1;
    } else {
      continue;
    }
    while (isBlankCode(text.charCodeAt(i))) {
      i++;
    }
    const sepEnd = i;

    // 값: 따옴표로 감쌌으면 따옴표 안 전체, 닫는 따옴표가 없으면(예: `password="hunter2`로
    // 글이 끊김) 그 줄 끝까지(줄바꿈 전까지, 없으면 문자열 끝까지) 통째로 가린다 — 공백에서
    // 멈추면 "비밀번호 뒤에 공백 섞인 글"이 남는다. 6단계 A2: 닫는 따옴표·`$(…)` 뒤에 바로 붙은
    // 꼬리(`"fake"pass9`)까지 값이다(`scanValueEnd`).
    const valueEnd = scanValueEnd(text, i);
    if (valueEnd === i) {
      continue; // 값이 없다.
    }

    const name = text.slice(nameStart, nameEnd);
    const sep = text.slice(nameEnd, sepEnd);
    const value = text.slice(sepEnd, valueEnd);
    result += text.slice(cursor, nameStart);
    result += isAlreadyRedacted(value)
      ? `${name}${sep}${value}`
      : `${name}${sep}${tag("secret-assignment")}`;
    cursor = valueEnd;
  }
  result += text.slice(cursor);
  return result;
}

// 공통 allowlist(설계 §3.5·작업 지시): curl-auth-user·secret-flag·attached-password가 함께
// 쓴다 — gitleaks "curl-auth-user" 규칙의 placeholder allowlist를 그대로 옮긴 것이다. 값이
// 사람이 일부러 넣은 자리표시자(placeholder) 꼴이면 가리지 않는다. 각 패턴은 단일 레벨
// 수량자뿐이고(`<...>`·`${...}`·`$(...)`·`{{...}}`처럼 바깥 괄호 안에서 괄호 자체는 다시
// 못 나오게 글자 클래스로 제한해 중첩이 없다) 매치된 값(이미 짧게 잘린 문자열)에만 적용되므로
// 선형이다.
const PLACEHOLDER_EXACT = new Set([
  "changeme",
  "changeit",
  "password",
  "pass",
  "pwd",
  "test",
  "token",
]);

// `PLACEHOLDER_EXACT`에서 가장 긴 단어 길이(`changeme`·`changeit`·`password`).
const PLACEHOLDER_EXACT_MAX = 8;

function isPlaceholderValue(value: string): boolean {
  // Perf fix: 값마다(한 줄에 `-p<값>`이 수만 개일 수 있다) 정규식 일곱 개를 다 돌리지 않게 첫
  // 글자로 갈라 그 글자로 시작할 수 있는 꼴만 본다. 각 꼴은 첫 글자가 정해져 있고(`*`·`x`·`<`·
  // `$`·`{`), 정해진 단어는 모두 `c`·`p`·`t`로 시작하므로 판정 결과는 가르기 전과 같다.
  switch (value.charCodeAt(0)) {
    case 0x2a: // *
      return /^\*+$/.test(value); // ***
    case 0x78: // x
    case 0x58: // X
      return /^x+$/i.test(value); // xxx…
    case 0x3c: // <
      return /^<[^<>]*>$/.test(value); // <user>·<pass>
    case 0x24: // $
      return (
        /^\$[A-Za-z_][A-Za-z0-9_]*$/.test(value) || // $VAR
        // F4(리뷰): `${VAR}`는 변수 이름만 있을 때만 placeholder다. 안에 `:-`·`:=`·`-`·`=`가
        // 있으면(`${PW:-fakepass123}` 같은 bash 기본값 문법) 진짜 값이 섞여 있을 수 있어 제외한다.
        /^\$\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(value) || // ${VAR}
        // F4(리뷰): `$(...)`는 안에 공백 없는 명령 이름 하나만 placeholder로 본다. `$(echo fakepass)`
        // 처럼 공백이 섞이면(인자가 있다는 뜻) 진짜 값일 수 있어 제외한다.
        /^\$\([^\s()]+\)$/.test(value) // $(cmd)
      );
    case 0x7b: // {
      return /^\{\{[^{}]*\}\}$/.test(value); // {{...}}
    case 0x63: // c
    case 0x43: // C
    case 0x70: // p
    case 0x50: // P
    case 0x74: // t
    case 0x54: // T
      return (
        value.length <= PLACEHOLDER_EXACT_MAX &&
        PLACEHOLDER_EXACT.has(value.toLowerCase())
      );
    default:
      return false;
  }
}

// Fix round 3: curl-auth-user·secret-flag·attached-password(mysql·sshpass)가 함께 쓰는
// "값 안에 따옴표가 섞인 토큰" 갈래(상수 하나로 묶어 세 규칙이 따로 베껴 쓰다 다시 어긋나지
// 않게 한다). 공백·따옴표가 아닌 글자 하나 또는 인용 구간(닫는 따옴표는 선택 — 안 닫히면
// 줄 끝까지, N1 교훈과 같은 원칙)의 반복이다. 각 대안이 "다음 글자가 무엇인가"(공백·따옴표가
// 아닌 한 글자 / `'` / `"`)로 바로 갈려 되짚을 일이 없어 선형이다. 정규식 리터럴이 아니라
// source 문자열로 둬서 `new RegExp`로 조합하는 자리에서만 쓴다.
// Fix round 4 L1: 이중 인용 안에서는 백슬래시+글자(`\"` 등)를 한 단위로 먹는다
// (`"hun\"ter2"`가 `\"`에서 끊겨 `ter2"`가 남던 자리). `[^"\\\r\n]`와 `\\.`는 첫 글자
// (백슬래시인가)로 갈려 겹치지 않는다. 단일 인용은 셸에서 백슬래시가 이스케이프가 아니라 그대로 둔다.
// 주의(L3): 닫는 따옴표가 선택이라 `''`·`""`를 "닫힌 빈 인용 하나"로도 "안 닫힌 인용 둘"로도
// 읽을 수 있다(읽는 방법이 여러 가지). 그래서 이 조각은 **반드시 정규식 맨 끝에만** 둔다 —
// 뒤에 실패할 수 있는 무엇이든 붙이면 그 읽는 방법을 전부 되짚어 지수 시간이 난다. 맨 끝이면
// 처음 고른(탐욕) 읽기가 곧 성공이라 되짚지 않는다.
const DQ_INNER_SOURCE = String.raw`(?:[^"\\\r\n]|\\.)*`;
const MIXED_VALUE_SOURCE = String.raw`(?:[^\s'"]|'[^'\r\n]*'?|"${DQ_INNER_SOURCE}"?)+`;
// Fix round 4 L1: 플래그 값 전체. `$(...)`·`${...}`로 시작하면(안에 공백이 있어도 하나로 묶으려고)
// 그 구간 뒤에 바로 붙은 꼬리(`$(echo fake)tail2`)까지 `MIXED_VALUE_SOURCE`로 이어 먹고, 아니면
// `MIXED_VALUE_SOURCE` 하나로 받는다(따옴표로 시작하는 값·인용 뒤 꼬리 `'hun'ter2`도 여기서 하나로
// 묶인다). 두 갈래 모두 `MIXED_VALUE_SOURCE`로 끝나므로 이 조각도 **정규식 맨 끝에만** 둔다(L3).
const DOLLAR_SOURCE = String.raw`\$\([^)\r\n]*\)?|\$\{[^}\r\n]*\}?`;
const FLAG_VALUE_SOURCE = String.raw`(?:${DOLLAR_SOURCE})(?:${MIXED_VALUE_SOURCE})?|${MIXED_VALUE_SOURCE}`;

const CODE_BACKSLASH = 0x5c,
  CODE_LINE_SEPARATOR = 0x2028,
  CODE_PARAGRAPH_SEPARATOR = 0x2029;

/**
 * 따옴표로 시작하는 값의 첫 인용 구간(닫는 따옴표는 선택)이 안쪽에서 끝나는 자리를 찾는다 —
 * 이중 인용은 `DQ_INNER_SOURCE`(`[^"\\\r\n]` 또는 백슬래시+줄바꿈 아닌 한 글자), 단일 인용은
 * `[^'\r\n]`와 같은 규칙이다. Perf fix: 예전에는 같은 꼴의 정규식(`QUOTED_HEAD_RE`)을 값마다
 * 돌렸는데, `-u "a:"` 같은 값이 수만 개인 줄에서 그 호출이 가장 비쌌다.
 */
function quotedInnerEnd(value: string, quote: number, start: number): number {
  let i = start;
  for (;;) {
    const c = value.charCodeAt(i);
    if (c === quote || c === CODE_LF || c === CODE_CR || Number.isNaN(c)) {
      return i;
    }
    if (quote === CODE_DQUOTE && c === CODE_BACKSLASH) {
      // `\\.`의 `.`는 줄 끝 글자(\n·\r·U+2028·U+2029)와 문자열 끝에는 안 맞는다.
      const next = value.charCodeAt(i + 1);
      if (
        Number.isNaN(next) ||
        next === CODE_LF ||
        next === CODE_CR ||
        next === CODE_LINE_SEPARATOR ||
        next === CODE_PARAGRAPH_SEPARATOR
      ) {
        return i;
      }
      i += 2;
    } else {
      i++;
    }
  }
}

/**
 * Fix round 4 L2: 플래그 값 **전체**(꼬리 포함)로 placeholder를 판정하고 가린 모양을 만든다.
 * 값 전체가 인용 하나(`"$PW"`)면 따옴표 안을, 아니면 값 그대로를 본다 — `${PW}hunter2`·
 * `"$PW"hunter2`처럼 앞 조각만 placeholder인 값은 가린다. placeholder면 `null`.
 * 따옴표로 시작한 값은 그 따옴표(닫혔으면 닫는 것까지)를 남기고, 꼬리는 태그 안으로 사라진다.
 */
function maskFlagValue(value: string, ruleName: string): string | null {
  const first = value.charCodeAt(0);
  if (first !== CODE_DQUOTE && first !== CODE_SQUOTE) {
    return isPlaceholderValue(value) ? null : tag(ruleName);
  }
  const tail = maskAfterOpenQuote(value, 1, first, ruleName);
  return tail === null ? null : value.charAt(0) + tail;
}

/**
 * `maskFlagValue`의 인용 갈래 — 여는 따옴표(`quote`) **다음** 자리 `start`부터 `text` 끝까지가
 * 값의 나머지일 때, 가린 나머지(태그 + 첫 인용이 닫혔으면 닫는 따옴표)를 돌려준다. 첫 인용이 값
 * 전체이고 그 안쪽이 placeholder면 `null`. curl-auth-user 통째 인용 갈래가 여는 따옴표를 다시
 * 붙였다 떼지 않고 바로 쓴다(Perf fix).
 */
function maskAfterOpenQuote(
  text: string,
  start: number,
  quote: number,
  ruleName: string,
): string | null {
  const innerEnd = quotedInnerEnd(text, quote, start);
  const closed = text.charCodeAt(innerEnd) === quote;
  const headEnd = closed ? innerEnd + 1 : innerEnd;
  if (
    headEnd === text.length &&
    isPlaceholderValue(text.slice(start, innerEnd))
  ) {
    return null;
  }
  return closed ? tag(ruleName) + String.fromCharCode(quote) : tag(ruleName);
}

// attached-password 규칙들이 문맥으로 보는 명령 이름(mysql·mariadb 계열은 F5 꼬리 20자까지).
const MYSQL_COMMAND_SOURCE = String.raw`(?:[Mm][Yy][Ss][Qq][Ll]|[Mm][Aa][Rr][Ii][Aa][Dd][Bb])[A-Za-z-]{0,20}`;
const SSHPASS_COMMAND_SOURCE = "[Ss][Ss][Hh][Pp][Aa][Ss][Ss]";

// 최종 리뷰: attached-password 안쪽 정규식 — 명령 이름 뒤 같은 줄(`rest`)에서 공백 뒤 소문자
// `-p` 값을 모두 찾는다(`i` 플래그 없음 — `-P`는 mysql 포트·sshpass 프롬프트). mysql 계열은 값이
// `-p`에 붙어 있을 때만(단독 `-p`는 비밀번호 묻기), sshpass는 공백으로 떨어져도 받는다. 값은
// `FLAG_VALUE_SOURCE`라 정규식 맨 끝이다(L3).
// Perf fix: `-p` 앞 공백은 뒤돌아보기(`(?<=\s)`) 대신 일치에 넣는다 — 앞 일치의 값은 끝의 공백을
// 먹지 않으므로 그 공백은 언제나 다음 일치가 쓸 수 있어 결과가 같고, 측정상 약 2배 빠르다. 캡처
// 그룹도 두지 않는다(일치마다 캡처 문자열을 만드는 비용이 컸다) — 일치는 언제나 공백 한 글자로
// 시작하므로 `maskAttachedP`가 그 뒤를 `maskAttachedToken`에 넘긴다.
// 6단계 A2: 따옴표로 감싼 플래그(`'-phunter2'`·`"-phunter2"`)도 받는다. 여는 따옴표 갈래는
// curl-auth-user 통째 인용(A)과 같은 꼴 — 인용 안(닫는 따옴표는 선택, N1 교훈) 뒤에 꼬리를
// `MIXED_VALUE_SOURCE`로 한 번 더 붙인다. 세 갈래가 첫 글자(`-`·`'`·`"`)로 바로 갈리고 모두
// `MIXED_VALUE_SOURCE`로 끝나 정규식 맨 끝이다(L3).
const attachedTokenSource = (gap: string): string =>
  String.raw`(?:-p${gap}(?:${FLAG_VALUE_SOURCE})|'-p[^'\r\n]*'?(?:${MIXED_VALUE_SOURCE})?|"-p${DQ_INNER_SOURCE}"?(?:${MIXED_VALUE_SOURCE})?)`;
const MYSQL_P_RE = new RegExp(String.raw`\s${attachedTokenSource("")}`, "g");
const SSHPASS_P_RE = new RegExp(
  String.raw`\s${attachedTokenSource(String.raw`\s*`)}`,
  "g",
);
const WHITESPACE_RE = /\s/;
// 여는 따옴표 + `-p`.
const QUOTED_FLAG_LENGTH = 3;
// `-p`.
const FLAG_LENGTH = 2;

/**
 * `token`의 `start` 자리부터 시작하는 `-p<값>`·`'-p<값>'`·`"-p<값>"` 하나를 가린 모양을 준다
 * (`token`의 `start` 앞은 그대로 둔다). placeholder거나 따옴표 안에 값이 없으면(`'-p'` — 단독
 * `-p`처럼 비밀번호 묻기) `null`. `spacedValue`는 sshpass처럼 `-p`와 값 사이에 공백이 올 수 있을
 * 때 — 정규식의 `\s*`와 같은 글자(`\s`)만 건너뛴다.
 */
function maskAttachedToken(
  token: string,
  start: number,
  spacedValue: boolean,
): string | null {
  const quote = token.charCodeAt(start);
  if (quote === CODE_SQUOTE || quote === CODE_DQUOTE) {
    const valueStart = start + QUOTED_FLAG_LENGTH;
    const rest = token.slice(valueStart);
    if (rest === "" || rest === token.charAt(start)) {
      return null;
    }
    const masked = maskAfterOpenQuote(
      token,
      valueStart,
      quote,
      "attached-password",
    );
    return masked === null ? null : token.slice(0, valueStart) + masked;
  }
  let valueStart = start + FLAG_LENGTH;
  if (spacedValue) {
    while (
      valueStart < token.length &&
      WHITESPACE_RE.test(token.charAt(valueStart))
    ) {
      valueStart++;
    }
  }
  const masked = maskFlagValue(token.slice(valueStart), "attached-password");
  return masked === null ? null : token.slice(0, valueStart) + masked;
}

/**
 * `rest`(명령 이름 뒤 같은 줄) 안의 `-p<값>`을 모두 가린다. Perf fix: `rest.replace(re, 함수)`는
 * 일치마다 캡처 인자를 만들어 함수를 불러서, 한 줄에 `-p<값>`이 수만 개인 입력에서 그 비용이
 * 가장 컸다. 같은 결과를 `exec` 반복과 문자열 이어 붙이기로 만든다. placeholder면 원문을 그대로
 * 둔다.
 */
function maskAttachedP(rest: string, re: RegExp, spacedValue: boolean): string {
  let out = "";
  let last = 0;
  re.lastIndex = 0;
  for (let m = re.exec(rest); m !== null; m = re.exec(rest)) {
    const whole = m[0];
    // 6단계 A2: 빈 일치면 한 칸 전진(지금 정규식은 최소 4글자라 안 나지만, 나면 제자리를 맴돈다).
    if (whole === "") {
      re.lastIndex++;
      continue;
    }
    const masked = maskAttachedToken(whole, 1, spacedValue);
    if (masked !== null) {
      out += rest.slice(last, m.index) + masked;
      last = m.index + whole.length;
    }
  }
  return out + rest.slice(last);
}

/**
 * `text.replace(re, 함수)`와 같은 결과를 `exec` 반복과 문자열 이어 붙이기로 만든다. Perf fix:
 * 캡처가 많은 정규식(curl-auth-user는 10개)은 일치마다 캡처를 함수 인자로 넘기는 비용이 컸다
 * (측정상 절반). `re`는 `g` 플래그여야 한다.
 */
function replaceMatches(
  text: string,
  re: RegExp,
  replace: (m: RegExpExecArray) => string,
): string {
  let out = "";
  let last = 0;
  re.lastIndex = 0;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    // 6단계 A2: 빈 일치면 한 칸 전진 — curl-auth-user 일치는 최소 4글자라 `redact` 입력으로는
    // 빈 일치를 만들 수 없어(테스트 불가) 방어만 둔다. 빈 일치는 원문을 그대로 남긴다.
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    out += text.slice(last, m.index) + replace(m);
    last = m.index + m[0].length;
  }
  return out + text.slice(last);
}

// curl-auth-user 규칙(아래 `rules`의 주석 참고)의 정규식.
const CURL_AUTH_USER_RE = new RegExp(
  String.raw`(?<=^|\s)(-u|--user|-U|--proxy-user)((?:=|\s){0,10})(?:"([^\s'":]{0,100}):(${DQ_INNER_SOURCE}"?(?:${MIXED_VALUE_SOURCE})?)|'([^\s'":]{0,100}):([^'\r\n]*'?(?:${MIXED_VALUE_SOURCE})?)|(?:(["'])([^\s'":]{0,100})\7|([^\s'":]{0,100})):(${FLAG_VALUE_SOURCE}))`,
  "g",
);

/** curl-auth-user 한 일치를 가린다(캡처 번호는 `CURL_AUTH_USER_RE` 순서). */
function maskCurlAuthUser(m: RegExpExecArray): string {
  const whole = m[0];
  const flag = m[1] ?? "";
  const sep = m[2] ?? "";
  const dqRestA = m[4];
  const sqRestA = m[6];
  if (dqRestA !== undefined || sqRestA !== undefined) {
    // 통째 인용: 비밀번호 자리(꼬리 포함)는 여는 따옴표 바로 뒤의 "인용으로 시작하는 값"의
    // 나머지라, `maskAfterOpenQuote`로 그대로 판정한다.
    const isDouble = dqRestA !== undefined;
    const tail = maskAfterOpenQuote(
      (isDouble ? dqRestA : sqRestA) ?? "",
      0,
      isDouble ? CODE_DQUOTE : CODE_SQUOTE,
      "curl-auth-user",
    );
    if (tail === null) {
      return whole;
    }
    const quote = isDouble ? '"' : "'";
    const user = (isDouble ? m[3] : m[5]) ?? "";
    return `${flag}${sep}${quote}${user}:${tail}`;
  }
  const userQuote = m[7] ?? "";
  const user = (m[7] !== undefined ? m[8] : m[9]) ?? "";
  const masked = maskFlagValue(m[10] ?? "", "curl-auth-user");
  if (masked === null) {
    return whole;
  }
  return `${flag}${sep}${userQuote}${user}${userQuote}:${masked}`;
}

const rules: readonly Rule[] = [
  {
    // gitleaks "private-key": (?i)-----BEGIN[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----[\s\S-]{64,}?KEY(?: BLOCK)?-----
    // 끝이 잘려도(닫는 줄 없이 로그가 끊겨도) 끝까지 가리도록, 닫는 줄을 못 찾으면 문자열 끝까지
    // 가져간다. 둘 다 단일 `[\s\S]` 수량자 하나뿐이라(중첩 없음) 길이와 무관하게 선형이다.
    name: "private-key",
    regex:
      /-----BEGIN[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----(?:[\s\S]*?-----END[ A-Z0-9_-]{0,100}PRIVATE KEY(?: BLOCK)?-----|[\s\S]*)/gi,
  },
  {
    // gitleaks에 해당 이름의 규칙 없음(자체 규칙, 설계 §4.5 표 2행): scheme://user:pass@ → 스킴은 남기고
    // 자격 증명만 가린다. 사용자 이름은 없을 수 있고(`scheme://:pass@host`), 비밀번호 안에
    // `@`·`/`·`#`가 날것으로 섞여도 **마지막** `@` 앞까지를 비밀번호로 본다.
    //
    // 스킴은 목록으로 좁히지 않고 일반적인 스킴 글자(영숫자·`+`·`.`·`-`)를 다 받는다 — 대신
    // `(?<![A-Za-z])`로 **스킴 글자가 막 시작하는 자리에서만** 시도한다(스킴의 "시작"은
    // RFC 3986상 항상 영문자이므로, 앞이 영문자가 아니기만 하면 된다 — 앞을
    // `[A-Za-z0-9+.-]`까지 막으면 `1.https://…`처럼 숫자·`.`·`-`·`+`가 스킴 앞에 바로 붙는
    // 입력에서 스킴이 시작을 못 해 비밀번호가 가려지지 않는 회귀가 생긴다). 이게 없으면
    // `"ws://".repeat(4만)`처럼 스킴이 반복되는 글에서 스킴 글자 하나하나가 전부 "스킴 시작"
    // 후보가 돼 시도 횟수가 불필요하게 늘어난다.
    // 비밀번호는 "다음이 `://`로 시작하지 않는 글자(공백·`@`·따옴표·백틱 제외)를 모은 뒤 `@`"의
    // 반복이다 — 글자마다 "다음 스킴의 `://`가 여기서 시작하는가"만 보고 멈추므로, 한 자리에서
    // 되짚는 범위가 (고정 상한이 아니라) **다음 `://`까지의 거리**로 저절로 짧게 끊긴다. 탐욕적
    // 반복이 가장 긴 후보에서 한 단위씩 물러나며 마지막 `@`를 찾아 M-1 동작은 그대로 유지된다.
    // 한계(F2): 비밀번호 **안에** `://`가 그대로 들어 있으면(`https://u:pa://ss@h`) 이 "다음
    // `://`에서 멈춘다"는 규칙 때문에 비밀번호를 끝까지 못 가린다 — 성능(선형 시간)을 지키려고
    // 받아들인 한계다. gitleaks 쪽에도 이런 입력을 돌려보는 규칙은 없다.
    name: "url-credentials",
    regex:
      /(?<![A-Za-z])([A-Za-z][A-Za-z0-9+.-]{0,31}):\/\/[^\s'"`:]{0,100}:(?:(?:(?!:\/\/)[^\s@'"`])*@)+/g,
    replace: (_m, scheme) => `${scheme}://${tag("url-credentials")}`,
  },
  {
    // gitleaks "github-pat": ghp_[0-9a-zA-Z]{36} · "github-fine-grained-pat": github_pat_\w{82}
    // 작업 지시대로 길이를 느슨하게: 접두사 뒤 [0-9a-zA-Z]{36,}(상한 없음 — 단일 클래스라 선형).
    // `gh[pousr]_`·`github_pat_`는 일반 단어와 안 겹치는 접두사라 앞뒤 `\b`를 없앤다 — `_`·숫자에
    // 바로 붙은 토큰(`foo_ghp_…`·`ghp_…_suffix`)도 잡는다.
    name: "github-token",
    regex: /gh[pousr]_[0-9a-zA-Z]{36,}|github_pat_[0-9a-zA-Z_]{36,}/g,
  },
  {
    // gitleaks "anthropic-api-key": \b(sk-ant-api03-[a-zA-Z0-9_-]{93}AA)…
    // 작업 지시대로 느슨하게: sk-ant- 뒤 영숫자·-·_ 20자 이상(OAuth sk-ant-oat01-… 포함, 상한 없음).
    // `sk-ant-`는 `sk-`만 있는 것보다 특이해서(일반 단어와 안 겹침) 앞뒤 `\b` 없이 그냥 찾는다.
    name: "anthropic-key",
    regex: /sk-ant-[A-Za-z0-9_-]{20,}/g,
  },
  {
    // gitleaks "openai-api-key": \b(sk-(?:proj|svcacct|admin)-…T3BlbkFJ…|sk-[a-zA-Z0-9]{20}T3BlbkFJ…)…
    // 느슨하게: sk-(proj-|svcacct-|admin-)? 뒤 영숫자·-·_ 20자 이상(상한 없음). `sk-`는 `ask-`·`desk-`
    // 같은 일반 단어 조각과 겹치므로 `(?<![A-Za-z0-9])`로 앞에 영숫자가 없을 때만 찾는다.
    name: "openai-key",
    regex: /(?<![A-Za-z0-9])sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/g,
  },
  {
    // gitleaks "aws-access-token": \b((?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16})\b
    // 접두사가 특이해 앞뒤 `\b`를 없앤다(`id_AKIA…`처럼 붙어도 잡는다). 값은 고정 16자라 상한 문제 없음.
    name: "aws-access-key",
    regex: /(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16}/g,
  },
  {
    // gitleaks "slack-bot-token": xoxb-[0-9]{10,13}-[0-9]{10,13}[a-zA-Z0-9-]* · "slack-app-token":
    // (?i)xapp-\d-[A-Z0-9]+-\d-[a-z0-9]+ — 설계 §4.5 표 3행대로 xox[baprs]- 전체로 느슨화. 접두사가
    // 특이해 앞뒤 `\b`를 없애고, 값은 단일 클래스 상한 없음으로 긴 토큰이 안 잘리게 한다.
    name: "slack-token",
    regex: /xox[baprs]-[A-Za-z0-9-]{10,}|xapp-[A-Za-z0-9-]{10,}/gi,
  },
  {
    // gitleaks "gcp-api-key": \b(AIza[\w-]{35})(?:[\x60'"\s;]|\\[nr]|$)
    // 접두사가 특이해 앞뒤 `\b`를 없앤다 — 뒤에 `_more`처럼 단어 문자가 바로 붙어도(`\b`라면 못
    // 잡는다) 35자 고정 길이라 상한 문제 없이 그대로 잡는다.
    name: "google-api-key",
    regex: /AIza[\w-]{35}/g,
  },
  {
    // gitleaks "stripe-access-token": \b((?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,99})…
    // `sk_`·`rk_`는 일반 단어와 겹칠 수 있어 `(?<![A-Za-z0-9])`만 쓰고, 값은 상한 없음(단일 클래스).
    name: "stripe-key",
    regex: /(?<![A-Za-z0-9])(?:sk|rk)_(?:test|live|prod)_[a-zA-Z0-9]{10,}/g,
  },
  {
    // gitleaks "jwt": \b(ey[a-zA-Z0-9]{17,}\.ey[a-zA-Z0-9/\\_-]{17,}\.(?:[a-zA-Z0-9/\\_-]{10,}={0,2})?)…
    // 접두사가 특이해 앞 `\b`를 없앤다(`x_eyJ….eyJ….sig`처럼 붙어도 잡는다). 각 구간은 단일 클래스
    // 상한 없음이라 긴 payload도 꼬리까지 가린다.
    name: "jwt",
    regex:
      /ey[a-zA-Z0-9]{17,}\.ey[a-zA-Z0-9/\\_-]{17,}\.(?:[a-zA-Z0-9/\\_-]{10,}={0,2})?/g,
  },
  {
    // gitleaks "curl-auth-user" 규칙을 옮김(설계 §3.5): `-u`·`--user`·`-U`·`--proxy-user`
    // (`=`·공백·붙여 씀 모두, F3)뒤 `user:pass`에서 비밀번호만 가린다(사용자 이름은 남긴다).
    // gitleaks 원본의 "curl 명령 안"이라는 문맥 조건은 뺐다(애매하면 가린다 — 설계 §3.5, R1
    // 컨트롤러 결정으로 유지: `docker run -u 1000:1000`도 의도대로 가려진다).
    // 구분자(`=`·공백)는 0~10자로 상한을 둔다(F3로 0도 허용하면서, 사용자 이름 클래스가 `=`를
    // 막지 않아 구분자와 사이에서 되짚을 수 있는 자리라 — 상한으로 끊어 선형을 지킨다).
    // F2: 따옴표 값이 새던 문제를 고치려고 세 갈래로 나눈다 — (A) `"user:pass with space"`처럼
    // 바깥 따옴표 하나가 `user:pass` 전체를 감싼 꼴(비밀번호 자리는 공백도 받되 따옴표·줄바꿈만
    // 뺀 단일 클래스), (B/C) 사용자 이름은 따로(따옴표로 감쌀 수도, 안 감쌀 수도 있음) 받고
    // 비밀번호는 이중/단일 인용·`$(...)`·`${...}`·안 감싼 값 중 하나(Fix round 2 N4: 사용자·
    // 비밀번호가 각각 따로 인용된 `"admin":"hunter2"` 꼴, `$(...)`·`${...}` 안에 공백이 있어도
    // 꼬리가 안 새게). 갈래마다 첫 글자(따옴표·`$`·일반 글자)로 바로 갈려 되짚을 일이 없다.
    // Fix round 2 N1 교훈: `$(...)`·`${...}`도 닫는 글자를 선택으로 뒀다(아래 secret-flag
    // 주석 참고 — 필수로 두면 닫는 글자가 없는 줄에서 제곱 시간이 난다).
    // Fix round 2 N3(오탐 수정): 플래그 앞이 줄 시작이거나 공백일 때만 찾는다(`(?<=^|\s)`,
    // attached-password와 같은 고정 폭 lookbehind) — `ghcr.io/org/web-ui:latest`·
    // `my-ubuntu:22.04`·`file-utils.ts:12`처럼 단어 중간의 `-u`까지 가리던 오탐을 막는다.
    // Fix round 3: 안 감싼 비밀번호 자리(B/C 공통)는 `MIXED_VALUE_SOURCE`를 써서
    // `admin:hun'ter 2'`처럼 따옴표가 섞인 토큰도 하나로 묶는다. 통째 인용(A)은 닫는
    // 따옴표 바로 뒤에 더 이어지는 글자가 있으면(`"admin:hun"ter2`) 그 자리부터
    // `MIXED_VALUE_SOURCE`를 한 번 더(0회 이상이 되도록 `?`로) 이어 붙여 꼬리까지 값에
    // 포함시킨다(Fix round 4부터는 이 꼬리도 비밀번호 자리와 함께 캡처해 placeholder 판정에 쓴다).
    // Fix round 4:통째 인용(A)을 이중·단일 두 갈래로 나눴다 — 하나로 묶으면 안쪽 글자 클래스가
    // 두 따옴표를 다 빼야 해서 `"admin:hun'ter2"`가 매치를 못 해 원문이 남았다. 닫는 따옴표도
    // 선택으로 바꿔(N1 교훈) 안 닫힌 `"admin:hunter2`도 가린다. 이중 인용 안은 `\"`를 한 단위로
    // 먹는다(L1). A의 비밀번호 자리(꼬리 포함)와 B/C의 값(`FLAG_VALUE_SOURCE` — `$(…)`·`${…}`·인용
    // 뒤 꼬리까지)은 `maskFlagValue`가 값 전체로 placeholder를 판정한다(L2). 어느 갈래든
    // `MIXED_VALUE_SOURCE`로 끝나 정규식 맨 끝이다(L3).
    name: "curl-auth-user",
    // Perf fix: `exec` 반복으로 돈다(`replaceMatches` 참고) — 정규식·바꾸기는 `CURL_AUTH_USER_RE`·
    // `maskCurlAuthUser`(위).
    apply: (text) => replaceMatches(text, CURL_AUTH_USER_RE, maskCurlAuthUser),
  },
  {
    // gitleaks "curl-auth-header"에서 curl 문맥 조건을 뺀 형태(설계 §3.5): `Authorization:`·
    // `Proxy-Authorization:`(대소문자 무시) 뒤 값을 줄 끝까지 통째로 가린다(F2 컨트롤러 결정 —
    // 따옴표는 무시하고 값이 따옴표로 시작해도 가린다). 값은 8자 이상일 때만 가려서 너무 짧은
    // 값의 오탐을 줄인다.
    // F1(ReDoS 수정): 콜론 앞뒤 공백은 `[ \t]*`(줄바꿈 제외)로, 값의 첫 글자는 공백이 아닌
    // 것으로 박아서 공백 구간을 `[ \t]*`와 값 클래스가 나눠 가질 방법이 하나뿐이게 했다(앞
    // 따옴표 + 긴 공백 + 꼬리에서 재앙적 백트래킹이 나던 자리 — `\s*`와 값 클래스가 둘 다
    // 공백을 받아 가지가 여러 개였다). 헤더 이름 뒤 `["']?`는 JSON 꼴(`"Authorization":"…"`)
    // 처럼 키를 감싼 따옴표가 콜론 앞에 올 때를 위한 것(F2). `\]?`·`[:=]`는 Fix round 2 N4
    // (`headers["Authorization"] = "…"`처럼 대괄호로 닫고 `=`로 잇는 꼴)를 위한 것 — 둘 다
    // 선택이거나 글자 하나뿐이라 겹치는 구간이 없다. Fix round 2 N2: 콜론 뒤에 줄바꿈 하나가
    // 끼어도(`Authorization:\n  Basic …`) 값으로 이어가려고 `(?:\r?\n[ \t]*)?`를 더했다 —
    // 줄바꿈은 공백·탭과 겹치지 않는 별도 글자라 `[ \t]*` 두 자리와 나눠 가질 방법이 여전히
    // 하나뿐이다(선형 유지).
    name: "auth-header",
    regex:
      /(Authorization|Proxy-Authorization)["']?\]?[ \t]*[:=][ \t]*(?:\r?\n[ \t]*)?(?:[^\s\r\n][^\r\n]{7,})/gi,
    replace: (_m, header) => `${header}: ${tag("auth-header")}`,
  },
  {
    // 업스트림 없음(설계 §3.5): `Cookie:`·`Set-Cookie:` 뒤 헤더 값 전체를 줄 끝까지 가린다
    // (F2 — 따옴표 무시, JSON 키 따옴표도 `["']?`로 받는다). 값이 하나도 없으면(`Cookie:`만
    // 있을 때) 클래스가 1자 이상을 요구해 그대로 안 가린다. F1 수정 근거·`\]?`·`[:=]`·줄바꿈
    // 허용(Fix round 2 N2·N4)은 auth-header와 같다.
    name: "cookie",
    regex:
      /(Cookie|Set-Cookie)["']?\]?[ \t]*[:=][ \t]*(?:\r?\n[ \t]*)?(?:[^\s\r\n][^\r\n]*)/gi,
    replace: (_m, header) => `${header}: ${tag("cookie")}`,
  },
  {
    // gitleaks "gitlab-pat"(옛 고정 20자) + GitLab 새 routable 형식(`glpat-<base64url>.<version>.
    // <checksum>`, 2025-07부터 GitLab.com 기본, gitleaks 이슈 #1655). 접두사 뒤 20~300자(단일
    // 클래스), 그 뒤 `.`로 이어지는 구간을 최대 두 번까지만 허용한다 — 바깥 반복이 2회로 상한
    // 있어 중첩 수량자가 아니라 선형이다.
    name: "gitlab-token",
    regex: /glpat-[A-Za-z0-9_-]{20,300}(?:\.[A-Za-z0-9_-]{1,50}){0,2}/g,
  },
  {
    // gitleaks "npm-access-token": `npm_` + 36자(npm 새 토큰 형식). 1단계와 같은 방식으로
    // 느슨하게 최소 36자만 본다(단일 클래스, 상한 없음).
    name: "npm-token",
    regex: /npm_[A-Za-z0-9]{36,}/g,
  },
  {
    // 업스트림에 공백 구분 규칙 없음 → gitleaks "generic-api-key"를 참고해 직접 작성(설계 §3.5):
    // `--password`·`--passwd`·`--passphrase`·`--token`·`--api-key`·`--apikey`·`--secret`·
    // `--client-secret` 뒤 `=`·공백으로 준 값만 가린다(대소문자 무시, F5). F5: 이름을
    // `--`+접두사(소문자·숫자·`-`, 상한 40자, 지연 수량자로 적게부터 시도)+핵심어+접미사(같은
    // 글자 집합, 상한 40자)로 넓혀 `--db-password`·`--access-token`도 잡는다. 접두사·접미사를
    // 40자로 묶어(중첩이 아니라 양쪽 다 상한 있는 반복 하나씩) 키워드가 없는 적대적 입력에서도
    // 되짚는 범위가 상수로 끊긴다. `--password-file`처럼 이름이 `-file`·`-path`·`-env`·
    // `-stdin`·`-cmd`·`-command`로 끝나면(값이 경로·이름이라) `replace`에서 되돌린다 — 접미사
    // 글자 집합이 그 글자들도 받아들이므로 구분자까지는 매치되지만 끝 검사로 걸러낸다.
    // F2: 값은 다섯 갈래(이중 인용, 단일 인용, `$(...)`, `${...}`, 안 감싼 값)로 받는다.
    // Fix round 2 N1(ReDoS): `$(...)`·`${...}`는 닫는 글자(`)`·`}`)를 **선택**으로 뒀다
    // (`\)?`·`\}?` — 따옴표 갈래와 같은 원칙). 처음엔 `)`를 필수로 둬서, 닫는 글자가 한 번도
    // 안 나오는 줄(`"--token=$( ".repeat(…)`)에서 플래그마다 줄 끝까지 읽고 되돌아가 제곱
    // 시간이 났다(재현: 1MiB에서 57.6초). 선택으로 바꾸면 닫는 글자가 없을 때 첫 시도가 줄
    // 끝까지를 **한 번에** 값으로 삼켜 끝나므로(실패 후 되돌아가는 과정이 없음) 선형이다.
    // Fix round 2 N4: 안 감싼 값 자리에 따옴표가 섞인 토큰(`hun'ter 2'`)도 하나로 묶어야
    // 해서 `MIXED_VALUE_SOURCE`(위 상수 — Fix round 3에서 curl-auth-user·attached-password와
    // 공유하게 뺌)를 쓴다 — 각 대안이 "다음 글자가 무엇인가"로 바로 갈리므로(공백·따옴표가
    // 아닌 한 글자 / `'` / `"`) 되짚을 일이 없어 선형이다.
    // R2(리뷰): 안 감싼 값이 `--`로 시작하면(다음 플래그) 값으로 보지 않는다(`(?!--)`).
    // curl-auth-user의 placeholder allowlist를 재사용한다.
    // Fix round 4: 값은 `FLAG_VALUE_SOURCE` 하나로 받는다 — 인용·`$(…)`·`${…}` 바로 뒤에 붙은
    // 꼬리(`'hun'ter2`·`$(echo fake)tail2`)까지 값이고(L1), placeholder는 `maskFlagValue`가
    // 값 전체로 판정한다(L2 — `${PW}hunter2`는 가린다). 정규식 맨 끝이다(L3).
    name: "secret-flag",
    regex: new RegExp(
      String.raw`(--[a-z0-9-]{0,40}?(?:password|passwd|passphrase|token|secret|api-key|apikey)[a-z0-9-]{0,40})(=|\s+)(?!--)(${FLAG_VALUE_SOURCE})`,
      "gi",
    ),
    replace: (m, name, delim, value) => {
      if (/(?:-file|-path|-env|-stdin|-cmd|-command)$/i.test(name)) {
        return m;
      }
      const masked = maskFlagValue(value, "secret-flag");
      return masked === null ? m : `${name}${delim}${masked}`;
    },
  },
  {
    // 업스트림 없음(설계 §3.5): mysql·mariadb 계열(F5: `mysql[a-z-]*`·`mariadb[a-z-]*`로 넓혀
    // `mysqladmin`·`mariadb-dump` 등도 잡는다, 대소문자 무시) 명령의 `-p<값>`(붙어 있을 때만 —
    // 단독 `-p`는 비밀번호를 묻는 옵션이라 제외하려고 값 클래스가 1자 이상을 요구한다).
    // 명령어와 `-p` 사이는 다른 플래그가 섞일 수 있어 지연 수량자로 찾되, 상한을 200자로 묶어
    // (중첩이 아니라 바깥 반복 1회에 상한 있는 꼴) 선형을 지킨다. `-p` 앞이 줄 시작이거나 공백일
    // 때만(`(?<=^|\s)`, 고정 폭 lookbehind) 찾아 `--path`처럼 다른 플래그 안의 `-p` 조각을
    // 피한다. 명령어 이름 글자 클래스도 20자로 상한을 둬 중첩 없이 선형을 지킨다.
    // F2: 값은 다섯 갈래(이중/단일 인용 — 안 닫히면 줄 끝까지 — `$(...)`·`${...}`(Fix round 2
    // N4, 안에 공백이 있어도 꼬리가 안 새게 — 닫는 글자는 N1 교훈대로 선택), 안 감싼 값)로
    // 받는다. Fix round 3: 안 감싼 값도 `MIXED_VALUE_SOURCE`를 써서 `-phun'ter 2'`처럼
    // 따옴표가 섞인 토큰을 하나로 묶는다(secret-flag·curl-auth-user와 같은 상수).
    // Fix round 4: 값은 secret-flag와 같은 `FLAG_VALUE_SOURCE`·`maskFlagValue`로 받는다(L1 인용·
    // `$(…)` 뒤 꼬리, L2 값 전체로 placeholder 판정). 정규식 맨 끝이다(L3).
    // 최종 리뷰: F5 때 규칙 전체에 `i`를 붙여 `-p`가 포트 `-P3306`과도 맞았고, 그걸 먹고 나면
    // 다음 일치가 명령 이름부터 다시 찾아야 해서 뒤의 진짜 `-p<값>`(그리고 한 명령 안 두 번째
    // `-p<값>`)이 샜다. 이제 명령 이름만 대소문자를 무시하고(글자마다 `[Mm]` 꼴, `i` 플래그 없음)
    // `-p`는 소문자만 본다. 명령 이름 뒤 같은 줄 전체를 한 번에 받아 그 안의 `-p<값>`을 **모두**
    // `MYSQL_P_RE`(sshpass는 `SSHPASS_P_RE`)로 가린다(200자 창은 없앴다 — 같은 줄이면 더 가리는 쪽). 바깥은 이름 뒤
    // 줄 끝까지 읽고 끝나며(되짚을 뒤 조건 없음), 안쪽은 값마다 앞으로만 나아가서 둘 다 선형이다.
    name: "attached-password",
    regex: new RegExp(String.raw`\b(${MYSQL_COMMAND_SOURCE})\b([^\n]*)`, "g"),
    replace: (_m, command, rest) =>
      `${command}${maskAttachedP(rest, MYSQL_P_RE, false)}`,
  },
  {
    // 업스트림 없음(설계 §3.5): `sshpass -p <값>`은 mysql 계열과 달리 값이 공백으로 떨어질 수
    // 있다(F3: 붙여 쓴 `-pfakepass123`·`-p"hunter2"`도 받으려고 `\s+`를 `\s*`로 완화). 대소문자
    // 무시(F5, `SSHPASS`). F2: 값은 mysql 규칙과 같이 다섯 갈래로 받는다(Fix round 3:
    // `MIXED_VALUE_SOURCE` 공유, Fix round 4: `FLAG_VALUE_SOURCE`·`maskFlagValue` 공유). 나머지
    // 구조·선형성 근거는 바로 위 mysql 규칙과 같다. 최종 리뷰: sshpass의 `-P`(프롬프트)도 mysql
    // 포트와 같은 이유로 소문자 `-p`만 보고, 이름 뒤 같은 줄의 `-p`를 모두 가린다(50자 창 없앰).
    name: "attached-password",
    regex: new RegExp(String.raw`\b(${SSHPASS_COMMAND_SOURCE})\b([^\n]*)`, "g"),
    replace: (_m, command, rest) =>
      `${command}${maskAttachedP(rest, SSHPASS_P_RE, true)}`,
  },
  {
    // 6단계 A2: 줄 맨 앞(들여쓰기 공백·탭 뒤) `-p<값>`은 명령 이름보다 앞이라 위 두 규칙(이름
    // 뒤만 본다)이 못 봤다. 같은 줄에 위 두 규칙의 명령 이름(mysql·mariadb 계열·sshpass)이
    // 있을 때만 그 첫 토큰을 가린다 — 같은 문맥 조건이다(`-phunter2 ssh host`는 그대로). 값은
    // mysql처럼 붙은 꼴만(`'-p…'`·`"-p…"` 포함), 가리는 일은 `maskAttachedToken`이 한다.
    // 선형: 줄 시작은 `(?<![^\n])`(문자열 처음 또는 `\n` 뒤)로, 앞보기의 `[^\n]`과 같은 글자
    // 집합이다 — `m` 플래그의 `^`는 `\r`·U+2028·U+2029 뒤에서도 서는데 앞보기는 그 글자를
    // 지나쳐 남은 글 전체를 훑어 제곱 시간이 났다(`"\r-px"` 반복 40만 자 9초, 수정 1차). 앞보기
    // 둘은 `-p`를 먼저 싸게 확인한 뒤 그 줄(다음 `\n`까지)을 한 번만 훑으며(이름 쪽 반복은 상한
    // 20자), 토큰은 정규식 맨 끝이다(L3).
    name: "attached-password",
    regex: new RegExp(
      String.raw`(?<![^\n])([ \t]*)(?=['"]?-p)(?=[^\n]*?\b(?:${MYSQL_COMMAND_SOURCE}|${SSHPASS_COMMAND_SOURCE})\b)(${attachedTokenSource("")})`,
      "g",
    ),
    replace: (_m, indent, token) =>
      `${indent}${maskAttachedToken(token, 0, false) ?? token}`,
  },
  {
    // gitleaks에 별도 규칙 없음(Authorization 헤더 값, 설계 §4.5 표 5행). 값은 상한 없음(단일 클래스)
    // 이라 500자가 넘는 토큰도 꼬리까지 가린다.
    name: "bearer",
    regex: /\bBearer\s+[^\s'"`;]+/gi,
  },
  {
    // gitleaks "generic-api-key"를 작업 지시의 고정 이름 목록으로 좁힌 버전(설계 §4.5 표 6행).
    // 핵심어 앞뒤에 영숫자·`_`·`-`가 붙은 환경 변수 꼴(`DB_PASSWORD`·`AWS_SECRET_ACCESS_KEY` 등)까지
    // 이름으로 잡는다. 정규식이 아니라 `redactSecretAssignment`로 직접 훑는다(위 설명 참고).
    name: "secret-assignment",
    apply: redactSecretAssignment,
  },
];

// Fix round 4(보안 재점검, Low): \p{Cf}는 배정된 문자만 맞아서, 화면 폭 0인 기본 무시 문자
// 일부가 빠졌다 - 미배정 태그 칸(U+E0000·U+E0002-E001F·U+E0080-E0FFF)·U+2065·U+FFF0-FFF8·
// 몽골 변형 선택자(U+180B-180D·U+180F). 같은 수법(핵심어 사이에 끼워 가리기를 피하고 화면엔
// 안 보임)을 또 쓸 수 있었다.
// 무조건 지우기 집합을 유니코드 서식(Cf) 범주와 '기본 무시 코드 포인트'
// (Default_Ignorable_Code_Point, DI) 범주의 합으로 넓혔다 - DI는 배정 여부와 상관없이 화면
// 폭 0으로 정의된 문자 전부를 담는 범주라 이번에 빠졌던 것들도 다 들어간다. DI가
// Fix round 2의 수작업 추가분(U+00AD·U+034F·U+115F·U+1160·U+17B4-17B5·U+180E·U+3164·
// U+FFA0·U+E0100-E01EF)을 전부 덮어서 그 추가분은 정리했다. Cf에는 있지만 DI에는 없는
// U+FFF9-FFFB(행간 주석 구분자)는 Cf 쪽으로 계속 덮인다.
// 변형 선택자(U+FE00-FE0F)는 DI에도 들어 있지만 전부 지우면 정상적인 이모지가 깨지므로,
// v 플래그의 집합 빼기(set subtraction, [[A]--[B]])로 이 범위만 무조건 지우기에서
// 빼내 별도의 조건부 규칙(ASCII 글자 뒤에서만, 아래)에 맡긴다. C0·C1 제어 문자(탭·LF·CR은
// 지금처럼 남긴다)는 그대로 둔다.
// 소스에 실제 제어 문자나 네 자리 유니코드 이스케이프를 그대로 타이핑하면 도구의 파라미터
// 처리 과정에서 실제 문자로(또는 둘레의 다른 글자까지 깨진 이스케이프 표기로) 바뀌어 버린
// 적이 있어, 이스케이프를 전혀 타이핑하지 않고 String.fromCodePoint와 코드로 만든
// 백슬래시로 패턴 문자열을 조립해 new RegExp에 넘긴다.
const CP = String.fromCodePoint;
const BACKSLASH = String.fromCharCode(92);
const UNICODE_FORMAT_PROPERTY_ESCAPE = BACKSLASH + "p{Cf}";
const DEFAULT_IGNORABLE_PROPERTY_ESCAPE =
  BACKSLASH + "p{Default_Ignorable_Code_Point}";
const UNCONDITIONAL_STRIP_UNION =
  UNICODE_FORMAT_PROPERTY_ESCAPE +
  DEFAULT_IGNORABLE_PROPERTY_ESCAPE +
  CP(0x0000) +
  "-" +
  CP(0x0008) +
  CP(0x000b) +
  "-" +
  CP(0x000c) +
  CP(0x000e) +
  "-" +
  CP(0x001f) +
  CP(0x007f) +
  "-" +
  CP(0x009f);
const UNCONDITIONAL_STRIP_PATTERN =
  "[[" +
  UNCONDITIONAL_STRIP_UNION +
  "]--[" +
  CP(0xfe00) +
  "-" +
  CP(0xfe0f) +
  "]]";
const UNCONDITIONAL_STRIP_RE = new RegExp(UNCONDITIONAL_STRIP_PATTERN, "gv");

// Fix round 3(성능 재점검, 작음): 글자 단위 반복(stripVariationSelectorsAfterAsciiWord)은
// 1Mi(1,048,576)자 입력에서 60ms대까지 걸렸고, 동시 부하에서 테스트 시간이 흔들릴 수 있어
// 정규식 하나(네이티브 엔진)로 바꿨다. 반복 버전에는 버그도 있었다 - 바로 앞 글자 하나만
// 보고 판단해서, 변형 선택자가 연속으로 여러 개 붙으면 첫 번째만 지우고 나머지는 남겼다
// (두 번째부터는 '바로 앞 글자'가 ASCII 글자가 아니라 변형 선택자 자신이라 조건이 꺼졌다).
// lookbehind로 ASCII 글자·숫자·밑줄·하이픈 바로 뒤인지 보고, 변형 선택자 연속 구간 전체를
// 욕심쟁이(greedy)로 모아 한 번에 지운다. 구간 바로 뒤가 키캡 결합 표시(U+20E3)면 지우지
// 않는다 - 구간 길이가 1일 때(키캡 그 자체)는 더 줄일 수 없어 앞보기가 실패하고 매치 전체가
// 실패해 그대로 남는다(숫자/#/* 뒤의 키캡 이모지를 지키는 자리). 길이가 여러 개인 구간은
// 욕심쟁이가 한 글자 물러나 다시 보므로 결과가 조금 달라질 수 있지만, 이 경로는 표준 키캡
// 모양(글자 하나)이 아니라서 실제로 마주칠 일이 거의 없다.
const VARIATION_SELECTOR_STRIP_PATTERN =
  "(?<=[A-Za-z0-9_-])[" +
  CP(0xfe00) +
  "-" +
  CP(0xfe0f) +
  "]+(?!" +
  CP(0x20e3) +
  ")";
const VARIATION_SELECTOR_STRIP_RE = new RegExp(
  VARIATION_SELECTOR_STRIP_PATTERN,
  "g",
);

/** 설계 §4.5 순서대로 규칙을 적용한다. 바뀐 자리는 `[가림:<규칙 이름>]`로 남는다. 보이지 않는
 * 서식 문자는 가리기보다 먼저 지운다(위 설명). */
export function redact(text: string): string {
  let result = text
    .replace(UNCONDITIONAL_STRIP_RE, "")
    .replace(VARIATION_SELECTOR_STRIP_RE, "");
  for (const rule of rules) {
    if (rule.apply) {
      result = rule.apply(result);
    } else if (rule.regex) {
      result = result.replace(
        rule.regex,
        rule.replace ?? (() => tag(rule.name)),
      );
    }
  }
  return result;
}

/** 자르는 자리가 서로게이트 쌍(이모지 등) 한가운데면 한 글자 앞으로 물러난다. */
function safeSliceEnd(text: string, end: number): number {
  if (end > 0 && end < text.length) {
    const code = text.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      return end - 1;
    }
  }
  return end;
}

/** 지운 뒤(`redact()` 첫 단계) 가린 뒤 자른다(먼저 자르면 접두사 규칙이 조각을 못 잡는다). */
export function redactAndTruncate(
  text: string,
  max: number = BUBBLE_MAX,
): string {
  const redacted = redact(text);
  if (redacted.length <= max) {
    return redacted;
  }
  return redacted.slice(0, safeSliceEnd(redacted, max - 1)) + "…";
}
