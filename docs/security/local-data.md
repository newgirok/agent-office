# 로컬 데이터 보안 규칙

agent-office는 로컬 전용이지만, 다루는 데이터는 **내 에이전트가 하는 모든 일**이다 — 파일 경로, 실행한 명령, 검색어, 프롬프트. 명령 안에는 토큰·비밀번호가 섞일 수 있다.
그래서 "내 PC 안에만 있다"를 코드로 지킨다. 이 문서의 규칙을 바꾸는 일은 승인 필수 영역이다([CLAUDE.md](../../CLAUDE.md#승인-필수-영역)).

`security` 에이전트는 이 문서의 항목 번호로 점검 결과를 적는다.

---

## S1. 듣는 주소

- 서버는 **`127.0.0.1`에만** 바인딩한다. `0.0.0.0`·`::`·LAN 주소 금지 — 같은 와이파이의 다른 기기가 내 에이전트 활동을 볼 수 있게 된다.
- 포트는 설정 한 곳에서만 정한다(0단계에서 정함).
- 데스크톱 앱(3단계)도 서버를 자기 프로세스 안에서 띄우지만 주소·포트 규칙은 그대로다 — `127.0.0.1:4280`만 열고, 그 포트로 화면도 함께 내보낸다.

## S2. 다른 웹사이트가 엿보지 못하게

브라우저에서 열린 **아무 웹사이트나** `ws://127.0.0.1:<포트>`에 접속하거나 요청을 보낼 수 있다. 막지 않으면 악성 페이지가 내 에이전트 활동을 읽어 간다.

- WebSocket 접속과 HTTP 요청은 **`Origin` 헤더를 검사**한다. 허용 목록(이 앱의 화면 주소 — 개발 모드는 Vite 포트, 앱 모드는 서버 자신의 포트 하나뿐인 목록)에 없으면 거절한다.
- **`Host` 헤더를 검사**한다. `127.0.0.1:<포트>`·`localhost:<포트>`가 아니면 거절한다 — DNS 리바인딩 방어. 화면 파일을 내보내는 정적 응답(3단계)도 같은 Host 검사를 거치고, `X-Content-Type-Options: nosniff`·`Cache-Control: no-cache`·`Content-Security-Policy: frame-ancestors 'none'`을 붙인다.
- CORS 응답 헤더에 `*`를 쓰지 않는다.
- `/ws`에는 **읽기 전용 토큰**이 있다(3단계). 실행마다 32바이트 난수를 메모리에만 두고, 화면은 쿼리 `?token=`으로 붙인다(브라우저 WebSocket은 헤더를 못 붙인다). Origin·Host를 통과한 **뒤에만** 상수 시간으로 비교하고, 틀리거나 없으면 403.
- 한계: 토큰 보호는 **앱 모드에서만** 온전하다.
  - 개발 모드(`pnpm dev`)는 Vite 프록시가 서버로 가는 요청에 토큰을 대신 붙여 준다 — 같은 PC에서 Origin을 흉내 낼 수 있는 비브라우저 프로그램도 그 프록시를 거치면 토큰 없이 붙는다(개발용이라 수용). `DEBUG=vite:proxy`를 켜면 개발 토큰이 터미널 로그에 보인다.
  - 4280 포트를 다른 프로그램이 먼저 잡고 있으면, hook이 보내는 `POST /events`(hook 쓰기 토큰·가리기 **전** 원문)를 그 프로그램이 대신 받을 수 있다 — 이미 있던 "같은 PC의 다른 프로그램" 한계(같은 사용자 프로그램은 토큰 파일·transcript도 읽을 수 있음)와 같은 범주로 본다. 구조를 바꾸는 일(hook이 포트 임자를 확인하는 등)은 승인 필수 영역이다.

## S3. 이벤트 받는 곳 (`hook → 서버`)

- hook 요청은 브라우저가 아니므로 `Origin`이 없다. **`Origin`이 있는 요청은 이벤트 받는 경로에서 거절**한다 — 웹페이지가 가짜 이벤트를 넣지 못하게.
- **설치별 비밀 토큰**을 요구한다(헤더). 없거나 틀리면 버린다 — Host·Origin 검사만으로는 같은 PC의 다른 프로그램이 가짜 이벤트를 넣는 것을 못 막는다. 토큰은 저장소 밖에 둔다.
- `Content-Type: application/json`만 받는다.
- 받은 이벤트는 계약(`packages/shared`) 스키마로 검사하고, 맞지 않으면 버린다. 본문 크기 상한은 **1MiB**(hook이 보내는 표준 입력 상한과 같다).
  - 7단계 구현: `session_id`·`agent_id`는 계약에서 128자 이하다(`HOOK_ID_MAX`). 넘는 이벤트는 다른 계약 위반과 같이 상태를 건드리기 전에 버리고, 버린 수 `schema`로만 센다(내용은 남기지 않음). `tool_use_id`·`cwd`·`agent_type`·`tool_name`에는 길이 상한이 없다(본문 1MiB 상한·화면 표시 자르기가 있음).
  - 승인 기다림 가드(7단계, [백엔드 규칙](../backend/conventions.md#서버))는 행이 `waiting`인 동안 60초 정리에서도 남는다. 기다림을 벗어나는 길(같은 이름 도구의 Post·막지 못한 `PreToolUse`·`Stop`·`UserPromptSubmit`·`SessionEnd`·`SubagentStop`)이 모두 가드를 지우고, 기다림 세션도 12시간 정리에서 지워진다. 그래서 가짜 이벤트로 기다림을 영영 묶거나 가드를 끝없이 쌓을 길은 없다. 행 없이 온 `SubagentStop`의 끝남 기억(`agent_id`가 있을 때만)은 60초 만료·정리로 지워진다.

## S4. 비밀값 가리기

- 명령·경로·검색어·프롬프트 글은 **서버에서 가린 뒤** 화면으로 보낸다. 화면 쪽에서 가리는 것은 인정하지 않는다(이미 소켓을 탔다). 가린 자리는 `[가림:<종류>]`로 남는다(예: `[가림:url-credentials]`·`[가림:github-token]`).
- 최소한 가릴 것(규칙 전체·정규식은 `apps/server/src/redact.ts` 주석에 근거와 함께 있다):
  - GitHub 토큰(`gh[pousr]_…`), Anthropic·OpenAI 키(`sk-ant-…`·`sk-…`), AWS 키(`AKIA…`), Slack·Google·Stripe 키, JWT, `Bearer …`.
  - GitLab 토큰 `glpat-`(옛 고정 20자 형식과 2025년 이후 routable 형식 모두).
  - `npm_` + 36자 토큰.
  - `Authorization`·`Proxy-Authorization`·`Cookie`·`Set-Cookie` 헤더 값 — 헤더 이름 뒤 **줄 끝까지** 가린다(다음 줄로 넘어간 값, JSON 안, `headers["Authorization"] = "…"` 꼴도 포함).
  - `curl -u`·`--user`·`-U`·`--proxy-user` 뒤 `user:pass`의 **비밀번호만**(사용자 이름은 남긴다) — curl 명령이라는 문맥 조건은 안 본다("애매하면 가린다" 원칙, 그래서 `docker run -u 1000:1000`의 뒤 값도 가려진다).
  - `--password`·`--passwd`·`--passphrase`·`--token`·`--secret`·`--api-key`·`--apikey` 뒤 값 — 이름 앞뒤에 다른 글자가 붙어도(`--db-password`), `=`·공백·인용(`"`·`'`)·`$(…)`·`${…}`·인용 뒤 꼬리까지 값으로 보고, 대소문자를 가리지 않는다. 다만 이름이 `-file`·`-path`·`-env`·`-stdin`·`-cmd`·`-command`로 끝나면(값이 경로·파일이라) 빼고, 값이 `--`로 시작하면(다음 플래그) 값으로 보지 않는다.
  - mysql·mariadb 계열 명령의 `-p<붙은 값>`(소문자 `-p`만 — 대문자 `-P`는 포트 옵션이라 다르다), `sshpass -p <값>`. 따옴표로 감싼 `'-phunter2'`·`"-phunter2"`와, 같은 줄에 mysql·mariadb·sshpass가 있을 때 줄 맨 앞 `-p<값>`도 가린다(6단계).
  - `password=`·`token=`·`secret=` 같은 대입 꼴(환경 변수처럼 이름 앞뒤에 글자가 붙은 `DB_PASSWORD` 등도 포함), URL 안의 `user:pass@`. 대입 값은 다음 공백·`;`·`&`까지이고(`|`는 값 끝이 아니다 — `password=p|ssw0rd`도 통째로), 인용·백틱·`$(…)`·`${…}` 안은 건너뛰고 그 뒤에 붙은 꼬리까지 값으로 본다(`DB_PASSWORD="fake"pass9`, 6단계).
- **명령 말풍선은 모델이 쓴 설명부터**(6단계): Bash·PowerShell은 도구 입력의 `description`(모델이 "무엇을 하는지" 짧게 쓴 자연어) **첫 줄**을 말풍선으로 쓰고, 없으면 명령 첫 줄을 쓴다([백엔드 규칙](../backend/conventions.md#서버)). description도 명령과 같은 가리기·자르기를 지난다. 그래서 description이 있으면 명령 원문(지금 규칙이 못 가리는 비밀이 든 명령 포함)은 말풍선에 나가지 않는다. 받아들인 한계 둘:
  - description 안에 구분자 없이 든 비밀(`password 값`처럼 띄어 쓴 것 등)은 못 가린다 — 띄어 쓴 꼴까지 가리면 일반 문장이 크게 망가진다. 이런 글은 기록 창(S5)에서도 그 에이전트가 있는 동안 최대 10줄까지 다시 보인다.
  - 말풍선·기록 창의 글은 모델의 **설명이지 실제 명령이 아니다** — 프롬프트 주입 등으로 둘이 다를 수 있다. 실제로 무엇이 실행되는지의 기준은 Claude Code 승인 창이다(승인 기다림 말풍선 `승인 기다림: <도구>`는 description을 쓰지 않는다).
- **자리표시자(placeholder)는 가리지 않는다**: 값 **전체**가 `changeme`·`password`·`pass`·`pwd`·`test`·`token`·`***`·`xxx…`·`$VAR`·`${VAR}`·`$(cmd)`·`<…>`·`{{…}}` 중 하나일 때만이다 — 값의 일부만 그런 모양이면(`${PW}hunter2`) 그래도 가린다.
- 원칙: **애매하면 가린다, 값만 가리고 명령·헤더 이름은 남긴다.** 정규식은 닫는 글자(따옴표·`)`·`}`)를 필수로 요구하지 않는다 — 필수로 두면 닫는 글자가 한 번도 안 나오는 긴 줄에서 되짚다 느려진다(재앙적 백트래킹). 알려진 한계: 줄을 넘어간 인용 값의 다음 줄은 안 가려진다(헤더 값은 예외), 비밀번호 **안에** `://`가 그대로 들어 있으면 끝까지 못 가린다. 과잉 가림(받아들인 쪽): `docker run -u 1000:1000`의 뒤 값, `--token-ttl 3600`처럼 비밀이 아닌 값도 이름이 맞으면 가려진다. 대입 값 뒤의 닫는 따옴표도 새 인용 시작으로 읽혀 뒤 글이 사라질 수 있다(`{"password":"x","user":"bob"}` → `{"password":[가림]`, `"api_key=\w+" 찾는 중` → `"api_key=[가림]`).
- 남는 누수(6단계 기준, 전체 표는 `redact.ts` 머리 주석): 대입 값을 셸처럼 다 풀지 않아 따옴표 밖 `&`·`;` 뒤 조각(`PASSWORD=abc&def9`의 `&def9`), `$()` 안 인용 속 `)`·중첩 `$()` 뒤, 따옴표 안 `\"` 뒤, 백슬래시로 이은 공백 뒤 조각이 남는다. `-p`는 따옴표 안 빈 `'-p'` 뒤 공백 다음 값, 줄 맨 앞 `-p <값>`(공백 뒤 값 — 줄 맨 앞은 붙은 값만 본다), 줄 이어 쓰기로 다음 줄에 온 `-p<값>`, 홀로 선 `\r`·U+2028·U+2029 뒤 `-p<값>`(줄은 `\n`으로만 나눈다 — 선형 성능과 맞바꿈)이 안 가려진다. 정규식 반복은 빈 일치면 한 칸 전진한다(지금 정규식에는 빈 일치가 없다).
- hook은 표준 입력을 그대로 127.0.0.1로 보낸다 — 가리는 일은 hook이 아니라 서버가 한다. 도구 **결과 본문**(`tool_response` — 파일 내용·명령 출력)·`prompt` 등은 서버가 받는 즉시 **계약 스키마(허용된 키 목록)로 걸러 메모리에서 버린다** — 저장하지도, 화면으로 내보내지도 않는다. 말풍선에는 "무엇을 했는지" 요약만 쓴다.
- `.env*` 파일은 경로만 보여 주고, 그 내용이 실린 필드는 버린다.
- 말풍선 글은 길이 상한을 둔다.
- 가리기 **전에**(자르기보다도 먼저) 화면 폭이 0인 서식·제어 문자를 지운다: 유니코드 서식(`\p{Cf}`) 범주 ∪ "기본 무시 코드 포인트"(`Default_Ignorable_Code_Point`) 범주 ∪ C0·C1 제어 문자(탭·LF·CR은 남김)의 합집합에서, 변형 선택자(U+FE00–FE0F)만 뺀다. 변형 선택자는 ASCII 글자·숫자·`_`·`-` 바로 뒤에 올 때만 따로 지우고, 그 뒤에 숫자·`#`·`*` 다음의 키캡 결합 문자(U+20E3)가 이어지면 지우지 않는다(키캡 이모지를 지킴). 글 방향을 속이는 문자(예: U+202E)뿐 아니라, 핵심어 글자 사이에 끼워 가리기 정규식이 못 맞게 하는 수법(끼운 문자는 화면에 안 보임)을 막는 용도다(2단계 화면 보안 점검에서 발견, 3단계에서 막음) — "애매하면 가린다"처럼 지워도 무해하다고 보는 쪽을 택했다(일부 복잡한 이모지가 단순해질 수 있음, 무해).

## S5. 화면에 그리기

- 말풍선 등 이벤트에서 온 글은 **텍스트로만** 그린다 — `textContent`·캔버스 `fillText`. `innerHTML`·`dangerouslySetInnerHTML` 금지. 명령 안에 `<script>`가 들어올 수 있다.
- 말풍선 기본 문구(글이 빈 문자열일 때만 보이는 "막혔어요"·"기다리는 중" 같은 상태별 안내)는 받은 글을 덮지 않는 **고정 문자열**이고 `textContent`로만 들어간다 — 이벤트에서 온 글이 아니므로 S5를 어기지 않는다.
- **팀 팻말**(프로젝트 이름)·구역 넘침 `+N`·팀 넘침 `+N팀`은 5단계부터 DOM이 아니라 3D 판 텍스처다 — 2D 캔버스에 `fillText`로만 그린다(`render3d/sign-face.ts`, HTML로 해석하지 않아 `<b>x</b>`는 글자 그대로). 텍스처는 URL을 만들지 않는다 — `toDataURL`·`toBlob`·`createObjectURL`을 쓰지 않고 `CanvasTexture`로 바로 올린다. 팻말 글은 `folder`(사용자 폴더 이름에서 온 값)라 S4 가리기를 거친 뒤에도 S5가 한 번 더 막는다(4단계 DOM 팻말은 `textContent`였다).
  - 9단계 구현: 팻말이 앞 칸막이의 검정 각인 명판·`+N` 카드·`+N팀` 판으로 바뀌었고 셋 다 같은 캔버스 `fillText`로만 그린다(`sign-face.ts`·`sign-plate.ts`). 명판 글은 라틴 글자만 대문자로 바꾼 뒤 그린다(`plateText` — `<img src=x>`도 `<IMG SRC=X>` 글자 그대로).
- **머리 위·역할 아이콘**(5단계, `overlay-icon.ts`)은 SVG를 `createElementNS`·`setAttribute`로만 만든다(`innerHTML` 금지). 그림은 코드 속 고정 줄 배열이라 이벤트에서 온 값이 들어가지 않는다.
- **역할 이름표**(4단계, `role.ts`)의 글자(`"팀장"`·`"개발자"` 등 고정 표 값, 못 찾으면 `agentType`의 원래 이름)도 `textContent`만. `agentType`은 서브에이전트를 부른 쪽(플러그인 등)이 주는 이름이라 믿지 않는다. 5단계 리드 이름표의 브랜치 꼬리(`branch` — 서버가 보낸 값)도 같다.
- 막힘 말풍선 문구 바꾸기(5단계, `failure-text.ts`)는 `막힘: <알려진 오류 종류>`만 고정 표의 한국어로 바꾸고, 표 찾기는 `Object.hasOwn`으로 한다(`__proto__`·`constructor` 같은 프로토타입 키가 표 값으로 읽히지 않게). 모르는 글은 받은 그대로 `textContent`.
- 앱 모드 제목 표시줄(4단계, `app-title-bar.tsx`)의 제목은 고정 문자열("에이전트 사무실")이고 아이콘은 `<rect>` 좌표로만 그린다(이벤트에서 온 값이 아님) — 그래도 창 안의 글자는 모두 `textContent` 원칙을 따른다. 5단계 상태 칩(`기다림 N`·`막힘 N`·`숨은 팀 N`)도 고정 글 + 수이고 React 텍스트로만 들어간다(6단계 짧은 글 `!N`·`×N`·`+N팀`도 같다).
- **최근 기록 창**(6단계, `history-panel.tsx`)은 모든 글(말풍선 글·역할·브랜치·폴더)을 React 텍스트로만 그린다. 상태 말·점 이름·빈 상태 안내는 고정 표 값이다. 이름표는 6단계부터 `button`이고, 그 `aria-label`은 `setAttribute`로 넣은 `<이름표 글> · <folder>`(서버가 가린 값)뿐이다.

## S6. 저장

- 기본은 **메모리에만** 둔다. 서버를 끄면 사라진다.
- 최근 기록(6단계, `lib/office/agent-history.ts`)은 **화면 메모리에만** key마다 10줄 둔다(`localStorage`·디스크 없음). snapshot에서 key가 빠지면(`SubagentStop`·`SessionEnd`·정리·다시 연결) 그 자리에서 비우고, 화면이 내려가면 구독을 풀고 놓는다. 앱을 다시 켜면 빈다.
- 디스크에 남기는 기능은 승인 필수 영역이다. 만든다면 저장소 밖(`~/.agent-office/`)에, 보관 기간과 지우는 방법을 함께 둔다. 저장소 안에 이벤트 기록을 두지 않는다(`.gitignore`).
- `~/.agent-office/`에는 설치기가 만든 파일(`token`·`server.json`·`hook.mjs` 복사본)과 표시 파일 `.agent-office-home`만 둔다(이벤트 내용 없음). 표시 파일은 `--purge`가 **설치기가 만든 폴더인지**를 확인하는 용도다 — 없으면 다른 폴더로 보고 지우지 않는다.
- 3단계(데스크톱 앱)부터 **두 번째 디스크 위치**가 있다: Electron `userData`(Windows `%APPDATA%\agent-office`)에 `window-state.json`(창 위치·크기·항상 위)·`settings.json`(알림 2개·로그인 시 시작)만 둔다 — 에이전트 이벤트·말풍선·폴더 이름은 담지 않는다. 같은 폴더 아래 Electron(Chromium)의 HTTP 캐시 등에 화면 파일(HTML·JS, 이벤트 내용 아님)이 남을 수 있다. 제거 프로그램이 이 폴더와 로그인 시작용 레지스트리 Run 값을 함께 지운다.
- OS 알림(Windows 알림 센터)은 알림을 디스크(알림 기록)에 남긴다 — 그래서 알림 본문에는 **고정 문구 + 숫자만** 넣는다(폴더·agentType·말풍선 글 없음). 안 그러면 OS가 대신 이 문서의 규칙을 어기게 된다.
- 창 제목(5단계, `document.title` — Electron이 창 제목으로 써 작업 표시줄·Alt+Tab에 보이고 다른 프로그램도 읽을 수 있다)도 같은 방식으로 **고정 글 + 수만** 담는다(`(기다림 3 · 막힘 1) 에이전트 사무실` — `windowTitle`, 폴더·말풍선 글 없음).
- 크래시 덤프를 만들지 않는다(`crashReporter`를 부르지 않음) — Windows가 OS 차원에서 만들 수 있는 것(WER)은 앱이 막을 수 있는 범위 밖이다.

## S7. 바깥으로 보내지 않기

- 텔레메트리·분석·오류 수집 서비스를 넣지 않는다.
- 글꼴·스크립트·그림을 외부 CDN에서 받지 않는다. 모두 저장소에 넣고 번들한다.
- 의존성 설치 스크립트가 바깥과 통신하는 패키지는 피한다.
- 의존성이 들고 온 Agent Skill(`SKILL.md`)은 Claude Code에 연결하지 않는다 — `pnpm-workspace.yaml`의 `skills.dirs: []`·`permissions.<패키지>.skills: false`로 끈다. 새 의존성 점검 때 확인할 항목이다(근거: `pixi.js`의 `SKILL.md`에 외부 WebFetch 지시가 있었음, 2단계).
  - 5단계 점검 기록: `three@0.187.0`·`@types/three`(와 그것이 끌고 온 `meshoptimizer`·`fflate`·`@tweenjs/tween.js`·`@dimforge/rapier3d-compat`·타입 패키지)에는 `SKILL.md`가 없고 설치 스크립트(`preinstall`·`install`·`postinstall`)도 없다. `pixi.js`는 지웠고 그 `permissions` 줄도 함께 뺐다.
- **3D 에셋은 같은 출처 파일로만 읽는다**(5단계): 모델·텍스처는 저장소(`apps/web/src/assets/office-3d/`)에 넣고 Vite `?url`로 번들해 `/assets/…` 파일로 받는다. `data:`·`blob:`·`http(s)` URI, glTF 안의 박힌 이미지, Draco·Meshopt·Basis 압축(디코더를 따로 받아야 함)은 쓰지 않고(`asset-files.test.ts`가 검사), `vite.config.ts`가 이 폴더만 인라인(`data:` URL)을 끈다 — 앱 CSP(`default-src 'self'`, `connect-src`에 `data:` 없음)를 풀지 않고 돈다. 팻말 글 텍스처는 URL 없이 캔버스에서 바로 올린다(S5).
  - 8단계 구현: 글꼴(IBM Plex Sans KR WOFF2 둘, `apps/web/src/assets/fonts/`)도 저장소 파일만 쓴다 — `styles/fonts.css`의 `@font-face` `url()`은 상대 경로뿐이고, 빌드에서 `/assets/…woff2` 같은 출처 파일로 나간다(`data:` 아님). CSP는 바꾸지 않았다 — `font-src`가 따로 없어 `default-src 'self'`가 글꼴에도 걸리고, 같은 출처 파일이라 그 안에서 읽힌다. 글꼴 로드가 막혀도 시스템 글꼴로 대체될 뿐이다.
- 데스크톱 앱(3단계)의 맞춤법 검사기는 끈다(`spellcheck: false`, `setSpellCheckerEnabled(false)`·`setSpellCheckerLanguages([])`) — 켜 둔 채로 확인했을 때 실제로 사전(`.bdic`) 11MB를 Google CDN(redirector.gvt1.com)에서 받은 적이 있다(2026-11-14, 고침).
- 설치판은 원격 디버깅 스위치(`--remote-debugging-port`·`--remote-debugging-pipe`)가 있으면 창·서버를 만들기 전에 끝낸다 — CDP로 다른 프로그램이 `/ws` 읽기 토큰을 꺼내 가지 못하게(개발판은 막지 않는다, 수용).
- `@electron/fuses`로 `RunAsNode`·`NodeOptions` 환경 변수·Node CLI inspect를 끄고, `OnlyLoadAppFromAsar`·asar 무결성 검사를 켜고, `GrantFileProtocolExtraPrivileges`도 끈다(앱이 `file://`을 쓰지 않음).
- 자동 업데이트를 두지 않는다(`publish: null`) — 없으면 설치 파일을 만들 때 업데이트 정보를 받으려다 실패한다.
- 바깥 통신은 설치·패키징 때뿐이다: 개발자가 의존성을 받을 때 Electron 바이너리(devDependency 자체)를 받고, 설치 파일을 만들 때(`dist`) electron-builder가 GitHub에서 7zip-win-x64·NSIS 빌드 도구를 받는다 — 둘 다 빌드 도구이고 앱이 실행될 때는 바깥과 통신하지 않는다. Squirrel.Windows용 `electron-winstaller`(쓰지 않음)의 설치 스크립트는 `pnpm-workspace.yaml`의 `permissions`로 끈다.
- **프로젝트 이름(`folder`) 계산이 네트워크를 타지 않게**(4단계): `cwd`를 위로 올라가며 `.git`을 찾는 `locateGit`은 UNC 경로(`\\host\share\...`)·Windows 장치 경로(`\\?\...`)나, `.git` 파일의 `gitdir:` 값이 그 꼴이면 **`fs`를 건드리지 않고 바로 `null`**을 돌려준다 — SMB로 원격 호스트에 접속하려다 수십 초 멈추는 것(사실상 바깥으로 나가는 요청)을 막는다. 그런 경로는 `cwd`의 마지막 조각으로만 표시된다.

## S8. hook은 관찰만

hook은 Claude Code 안에서 돌기 때문에, 잘못 만들면 에이전트 동작 자체를 바꾼다.

- **stdout에 아무것도 쓰지 않는다.** 일부 hook은 stdout 내용이 에이전트 맥락에 들어가거나 허용·거절 결정으로 읽힌다.
- **항상 종료 코드 0으로 끝난다.** 0이 아닌 코드(특히 2)는 도구 실행을 막을 수 있다.
- 서버가 꺼져 있거나 느려도 Claude Code를 기다리게 하지 않는다 — 짧은 시간 제한, 실패는 조용히 버린다. 지금 값: 요청 시간 제한 `REQUEST_TIMEOUT_MS` 700ms, 무슨 일이 있어도 끝내는 워치독 `WATCHDOG_MS` 1500ms(`hooks/agent-office-hook.mjs`). 두 상수는 원문 확인 테스트(`agent-office-hook-limits.test.ts`)가 고정한다 — 부하 대비 여유를 둔 시간 테스트(워치독 1500 + 여유 1300 = 상한 2800ms)만으로는 워치독이 슬쩍 커지는 것을 못 잡아서다. hook은 `async: true`라 이 시간 동안에도 Claude Code는 기다리지 않는다.
- hook 스크립트는 받은 이벤트 내용을 **실행하거나 셸에 끼워 넣지 않는다.** 표준 입력을 그대로 서버에 넘기기만 한다.
- hook은 **백그라운드(`async: true`)로 등록**하고, `onFailure: "block"`을 쓰지 않는다.
- 서버 `/events`는 무엇을 받든 **본문 없는 `204`**만 답한다 — 응답 본문(JSON)이 Claude Code에 지시로 읽힐 수 있다.
- hook 설치·수정은 사용자의 `~/.claude/settings.json`을 바꾸는 일이라 승인 필수 영역이다. 설치 전 바뀌는 내용을 사용자에게 보여 준다.
