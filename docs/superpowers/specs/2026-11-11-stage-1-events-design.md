# 1단계(이벤트 받기) 설계

> 상태: **승인됨** (2026-11-11, 사용자: "승인, 진행해줘" — 문서와 §7 🔴 목록 전체. hook 실제 설치는 구현 마지막에 바뀔 내용을 보고 다시 확인). 사용자 결정: "추천안으로 하고 승인받자"(2026-11-11).
> 표시: **[사용자]** 사용자가 정한 것 · **[내 판단]** 조사를 근거로 내가 정한 것 · 🔴 승인 필수 영역
> 근거: [ADR 001](../../adr/001-local-only-hook-events.md) · [ADR 002](../../adr/002-stage-0-stack.md) · [백엔드 규칙](../../backend/conventions.md) · [보안 규칙](../../security/local-data.md) · [PRD](../../prd.md) · 1단계 기술 조사(2026-11-11, 아래 "근거" 표)

## 1. 의도

실제 Claude Code 세션의 활동이 **hook → 서버 → 화면 글 목록**으로 흐르게 한다. 사무실 그림은 아직 없다 — 1단계는 파이프와 안전장치다. 2단계 이후의 사무실·트레이 앱은 이 파이프가 내보내는 **화면 이벤트**만 보고 그린다.

**완료 기준**(로드맵·테스트 전략 그대로):
1. 실제 세션의 이벤트가 글 목록에 **500ms 안에** 뜬다.
2. 서버를 꺼도 Claude Code가 평소대로 돈다.
3. 보안 **S1~S5·S8** 점검 통과.

## 2. 범위 · 비목표 · 반목표

**범위**: hook 스크립트와 설치·제거기, 서버 `/events`·`/ws`, 계약(받는 이벤트·화면 이벤트)과 분류·말풍선 요약, 비밀값 가리기, 메모리 상태, 화면 글 목록, 테스트. 0단계에서 미뤄 둔 것(서버 오류 리스너·종료 처리, `.mjs` 린트, web의 Node 타입 분리)도 여기서 한다.

**비목표**: 픽셀아트(2단계), 트레이 앱(3단계), 서브에이전트를 캐릭터로 나누기(4단계 — 1단계는 글 목록에 행으로만 보인다), 이벤트를 디스크에 남기기(S6, 하지 않음), 세션 필터.

**반목표**: hook 때문에 Claude Code가 느려지거나 동작이 바뀌는 것 · 가리기 전 글이 로그·소켓·메모리에 남는 것 · 다른 웹페이지나 같은 PC의 다른 프로그램이 활동을 읽거나 가짜 이벤트를 넣는 것 · 반쯤 고친 저장소 코드가 모든 세션에서 hook으로 도는 것.

## 3. 전체 흐름

```
Claude Code (모든 프로젝트 세션)
  │ hook 12종, 백그라운드(async) · 셸 없이 node 실행
  ▼
~/.agent-office/hook.mjs   ← 설치 때 저장소에서 복사(저장소 코드를 직접 실행하지 않음)
  │ 표준 입력 그대로 POST + 헤더(토큰·보낸 시각), 1초 제한, stdout 없음, 종료 0
  ▼
apps/server  POST /events  (127.0.0.1:4280)
  │ 경비(Origin 없음·Host·JSON·토큰·64KiB) → 항상 본문 없는 204
  │ 검사(Zod, 모르는 필드 버림) → 정규화(분류·말풍선 재료) → 가리기 → 자르기 → 상태 갱신
  ▼
메모리 상태(에이전트 목록) ──WebSocket /ws(Origin·Host 검사)──▶ apps/web 글 목록 (127.0.0.1:4281)
```

## 4. 결정

### 4.1 hook 스크립트 (`hooks/agent-office-hook.mjs`) [내 판단]

> 구현 뒤 바뀐 점(머지 뒤 docs-writer): 4단계의 전송 방식을 `fetch`가 아니라 `node:http`의 `http.request`로 바꿨다(이유는 아래 4번). 시간 제한도 `AbortSignal.timeout(1000)`이 아니라 `700`으로 줄였다(워치독 1500ms보다 넉넉히 먼저 끝나도록). 나머지(복사·상한·토큰·server.json·종료 규칙)는 그대로다.

- **설치 때 `~/.agent-office/hook.mjs`로 복사**하고, Claude Code는 그 복사본을 실행한다. 저장소 main 폴더를 고치는 중이어도 실행 중인 hook은 바뀌지 않는다("main = 실사용 앱" 걱정을 구조로 없앰). 고친 hook을 쓰려면 설치기를 다시 돌린다.
- 순수 JS, 의존성 없음, 빌드 없음. 하는 일:
  1. 시작하자마자 `setTimeout(() => process.exit(0), 1500).unref()` — 무슨 일이 있어도 1.5초 안에 끝난다.
  2. 표준 입력을 읽는다(상한 1MiB — 넘으면 보내지 않고 끝).
  3. `~/.agent-office/token`과 `server.json`(`{ "port": 4280 }`)을 읽는다. 없으면 조용히 끝.
  4. `node:http`의 `http.request({ host: "127.0.0.1", port, path: "/events", method: "POST", agent: false, headers: { "content-type": "application/json", "authorization": "Bearer <토큰>", "x-agent-office-sent-at": "<Date.now()>" }, signal: AbortSignal.timeout(700) })`로 표준 입력을 그대로 보낸다. `fetch`가 아닌 이유: `fetch`는 기본으로 3xx를 따라가고(`redirect: "follow"`), 프록시 환경 변수(`HTTP_PROXY` 등)를 타는 설정도 있어 — 둘 다 요청이 `127.0.0.1` 밖으로 나갈 길이 된다(S1·S7). `http.request`는 리다이렉트를 따라가지 않고, `agent: false`면 어떤 프록시도 타지 않는다.
  5. 모든 오류 무시, **stdout·stderr에 아무것도 쓰지 않음**, 항상 `exit(0)`.
- 받은 내용을 해석·실행하지 않는다. 보낸 시각은 **헤더**로 붙여 본문은 그대로 둔다(S8 "그대로 넘기기만").
- 주소는 `localhost`가 아니라 `127.0.0.1` 고정(IPv6를 먼저 시도하는 지연을 피함).
- 근거: async hook은 stdout의 JSON(`systemMessage`·`additionalContext`)이 다음 턴에 Claude에게 전달되고, Claude Code의 `timeout`이 적용되지 않는다 → stdout 금지·자체 시간 제한이 필수. 이 PC 측정: 서버 꺼짐 ~100ms, 응답 없는 서버 ~1.1초, 정상 89ms. 실제 세션(1단계 완료 확인): 지연 5~26ms, 서버 꺼짐 때 170~200ms.

### 4.2 설치·제거기 (`hooks/install.mjs`, `hooks/uninstall.mjs`) 🔴 [내 판단]

`pnpm hooks:install` / `pnpm hooks:uninstall`. 순수 JS, 의존성 없음.

**설치**
1. `~/.agent-office/`(폴더)를 만들고, `token`이 없으면 `randomBytes(32).toString("base64url")`로 만든다(`flag: "wx"` — 있으면 그대로 둠).
2. `server.json`에 현재 서버 포트(`readPorts(process.env).server`)를 쓴다. `hook.mjs`를 저장소에서 복사한다.
3. `~/.claude/settings.json`을 읽는다. 없으면 `{}`로 시작, **파싱 실패면 중단**(손대지 않음). `disableAllHooks`가 켜져 있으면 경고한다.
4. 아래 12개 이벤트에 우리 핸들러를 **덧붙인** 새 내용을 만들고, **바뀌는 부분을 보여 준 뒤 `y`를 받아야만** 쓴다.
   - 핸들러: `{ "type": "command", "command": "<node.exe 절대 경로>", "args": ["<절대 경로>/hook.mjs"], "async": true }` — matcher 생략(=전부), 셸 없는 실행, `onFailure` 없음.
   - `command`는 리터럴 `"node"`가 아니라 **설치기를 돌린 Node의 `process.execPath`**(예: `C:\nvm4w\nodejs\node.exe`)를 쓴다. 셸 없는 실행은 Windows에서 `.exe`가 붙은 실행 파일이어야 해서, `"node"`로 두면 이벤트가 소리 없이 하나도 안 갈 수 있다. Node 설치 위치가 바뀌면 설치기를 다시 돌린다(설치기가 이 점을 안내). [내 판단]
   - 이벤트: `SessionStart` `SessionEnd` `UserPromptSubmit` `PreToolUse` `PostToolUse` `PostToolUseFailure` `PermissionRequest` `Notification` `SubagentStart` `SubagentStop` `Stop` `StopFailure`.
5. 쓰기 전 **백업**(`settings.json.agent-office-backup`, 처음 한 번), 같은 폴더 임시 파일에 쓴 뒤 rename, 다시 읽어 확인.
- **같은 항목이 이미 있으면 다시 넣지 않는다** — 우리 항목은 `args[0]` 경로로 알아본다(Windows: 대소문자 무시, `\`·`/` 같게).

**제거**: 우리 항목만 지우고, 비게 된 묶음·이벤트 키를 정리한다. 같은 확인 절차. `--purge`면 `~/.agent-office/`도 지운다.

**테스트용**: settings 경로와 홈 폴더는 환경 변수(`AGENT_OFFICE_CLAUDE_SETTINGS`, `AGENT_OFFICE_HOME`)로 바꿀 수 있고, `--yes`로 확인을 건너뛸 수 있다(테스트·자동화 전용).

### 4.3 계약 (`packages/shared`) [내 판단 — 분류는 사용자 승인된 것]

**받는 이벤트**: `z.discriminatedUnion("hook_event_name", [...12종])`. `z.object`(모르는 키 버림)로 **필요한 필드만** 둔다 — 버리는 것 자체가 허용 목록이다.

| 이벤트 | 두는 필드(공통: `session_id`·`cwd`·`agent_id?`·`agent_type?`) |
|---|---|
| `PreToolUse` | `tool_name`, `tool_use_id`, `tool_input`(아래 요약 재료 키만) |
| `PostToolUse` · `PostToolUseFailure` | `tool_name`, `tool_use_id` (**`tool_response`·`error`는 두지 않음** — S4) |
| `PermissionRequest` | `tool_name`, `tool_input`(요약 재료 키만) |
| `Notification` | `notification_type` (**`message`는 두지 않음**) |
| `SessionStart` | `source` |
| `SessionEnd` | `reason` |
| `SubagentStart` · `SubagentStop` | `agent_id`, `agent_type` (`last_assistant_message`는 두지 않음) |
| `UserPromptSubmit` · `Stop` | (공통 필드만 — `prompt`·`last_assistant_message`는 두지 않음) |
| `StopFailure` | `error`(종류 문자열만, `error_details`는 두지 않음) |

`tool_input`에서 남기는 키: `file_path`·`notebook_path`·`path`·`pattern`·`command`·`url`·`query`·`description`·`subagent_type`. 나머지(파일 내용 `content`·`new_string` 등)는 버린다.

**화면 이벤트**(서버 → 화면, `type`으로 구분):
```ts
type AgentView = {
  key: string;            // `${sessionId}` 또는 `${sessionId}:${agentId}`
  sessionId: string; agentId: string | null; agentType: string | null; // null이면 메인
  folder: string; branch: string | null;     // 이름표 — cwd의 마지막 폴더 이름, git 브랜치
  status: "working" | "waiting" | "done" | "idle" | "failed";
  waitingReason: "permission" | "question" | null;
  activity: Activity | null;                 // status = working일 때만
  bubble: string;                            // 가린 뒤·80자 이하
  updatedAt: number;                         // 서버가 받은 시각(ms)
  latencyMs: number | null;                  // 받은 시각 - hook이 보낸 시각
};
type ScreenMessage =
  | { type: "snapshot"; agents: AgentView[] }   // 연결 직후 한 번
  | { type: "upsert"; agent: AgentView }
  | { type: "remove"; key: string };
```
- 화면은 이 타입만 `import type`으로 쓴다(번들에 Zod가 들어가지 않음).

> 구현 뒤 바뀐 점(머지 뒤 docs-writer): 화면의 `ScreenMessage` 모양 검사(Zod 없는 손으로 쓴 가드)는 "타입만 import type" 원칙에 예외를 하나 둔다 — `STATUSES`·`ACTIVITIES` 같은 **Zod 없는 상수 배열**은 값으로 `import`해 허용 목록을 만든다(타입은 여전히 `import type`). 번들에 Zod는 그대로 안 들어간다.
- `classifyTool(toolName): Activity` — 백엔드 규칙의 표 그대로(내장 표 → MCP 동사 → `other`, Bash는 언제나 `execute`).
- `summarize(event): string` — 말풍선 재료(가리기 전). 예: Read `auth.ts 읽는 중` · Grep `"useSession" 찾는 중` · Edit/Write `relay.ts 고치는 중` · Bash `pnpm test 실행 중`(명령 앞부분) · WebSearch `웹 검색: …` · WebFetch `웹 읽기: <호스트>` · Agent `reviewer에게 맡김` · MCP `<서버> · <도구>` · 기다림 `승인 기다림: Bash`. `.env*` 파일은 이름만.

### 4.4 서버 (`apps/server`) [내 판단]

**경로**
- `POST /events` — 경비(아래) → 처리. **어떤 경우에도 본문 없는 `204`**(경비에 걸려도, 검사 실패여도, 크기 초과여도). 막힌 이유는 화면이 아니라 서버 메모리의 **횟수**로만 센다.
  - 경비: `Origin` 헤더가 있으면 버림(S3) · `Host`가 `127.0.0.1:<포트>`·`localhost:<포트>`가 아니면 버림(S2) · `content-type`이 JSON이 아니면 버림 · `authorization` 토큰이 틀리면 버림(sha256 해시 후 `timingSafeEqual`) · 본문 64KiB 초과면 버림(`hono/body-limit`, `onError`도 204).

> 구현 뒤 바뀐 점(머지 뒤 docs-writer): 본문 상한을 64KiB → 1MiB로 올렸다(2단계 전 작업 — hook은 이미 1MiB까지 보낸다). 나머지 경비 순서·방식은 그대로다.
- `GET /ws` — `Origin`이 `http://127.0.0.1:<웹 포트>`·`http://localhost:<웹 포트>`, `Host`가 위와 같을 때만 업그레이드, 아니면 `403`. 화면이 보내는 메시지는 무시(보기만 한다), `maxPayload` 1KiB.
- 그 밖의 경로는 404. CORS 헤더를 내지 않는다.

**처리 순서**: 검사 → 정규화(말풍선 재료 만들기) → **가리기 → 자르기(80자)** → 상태 갱신 → 중계. 백엔드 규칙은 "검사 → 가리기 → 정규화"로 적혀 있는데, 말풍선 재료(도구 입력에서 고른 몇 개의 값)를 먼저 만들어야 가릴 대상이 정해지므로 이 순서로 한다 — 규칙의 뜻("가리기 전 글이 밖으로 나가지 않는다")은 같다. 가리기 전 글은 함수 안에서만 존재하고 로그·상태·소켓으로 나가지 않는다. 머지 뒤 docs-writer가 백엔드 규칙 문구를 맞춘다. [내 판단]

**상태 규칙**(PRD·설계 0단계 §5와 같음)
| 이벤트 | 결과 |
|---|---|
| `SessionStart` | 메인 행 생김, `idle` |
| `UserPromptSubmit` | `working` / `think` |
| `PreToolUse` | `working` / `classifyTool` (AskUserQuestion이면 `waiting`/`question`) |
| `PostToolUse`·`PostToolUseFailure` | `working` / `think`(다음 도구 전까지 생각 중), 기다림 풀림 |
| `PermissionRequest`·`Notification(permission_prompt)` | `waiting`/`permission` |
| `Notification(agent_needs_input·elicitation_dialog·elicitation_url_dialog)` | `waiting`/`question` |
| `Notification(idle_prompt)` | `idle` |
| `Stop` | `done`, 말풍선 "끝났어요" |
| `StopFailure` | `failed` |
| `SubagentStart` / `SubagentStop` | 서브에이전트 행 생김 / 없어짐 |
| `SessionEnd` | 그 세션의 행 모두 없어짐 |
| 그 밖의 `Notification` | 버림 |
- 행이 없는 에이전트의 이벤트가 오면(서버를 세션 도중에 켬) 그때 행을 만든다.
- **순서 뒤바뀜**: 이벤트마다 hook 프로세스가 따로 돌아 Pre/Post가 거꾸로 올 수 있다. 서버는 `tool_use_id`별로 "끝남"을 짧게(60초) 기억해, 이미 끝난 도구의 늦은 Pre는 무시한다.
- **정리**: 30분 동안 아무 이벤트가 없는 세션은 없앤다(SessionEnd가 오지 않는 경우 대비).
- **브랜치**: `cwd`에서 위로 올라가며 `.git`을 찾아 `HEAD`를 읽는다(worktree의 `gitdir:` 파일도 따라감). 자식 프로세스 없이 파일만 읽고, 경로별 30초 캐시, 읽기 크기 상한 4KiB.

**중계**: 연결 직후 `snapshot`, 이후 `upsert`·`remove`. 연결마다 `bufferedAmount` 1MiB를 넘으면 `close(1013)`로 끊는다(화면이 다시 붙으면 스냅샷부터) — 쌓아 두지 않는다. 30초 ping/pong, 응답 없으면 끊음.

**0단계에서 미룬 것**: 시작 뒤 서버 `error`는 stderr에 한 줄 남기고 리스너를 정리 · `close()`는 WebSocket 연결을 먼저 닫고 `closeAllConnections()` 뒤 서버를 닫는다.

**토큰**: 서버는 시작할 때 `~/.agent-office/token`을 읽는다. **없으면 모든 이벤트를 버리고**, 시작 로그에 `pnpm hooks:install을 먼저 실행하세요` 한 줄을 남긴다(서버는 토큰을 만들지 않는다 — 만드는 곳은 설치기 하나).

### 4.5 비밀값 가리기 (`apps/server/src/redact.ts`) [내 판단]

> 구현 뒤 바뀐 점(머지 뒤 docs-writer): URL 자격 증명을 `scheme://***:***@`가 아니라 `scheme://[가림:url-credentials]`로 가린다 — 모든 규칙이 `[가림:<규칙 이름>]` 한 가지 표기를 쓰게 통일했다(아래 줄 반영).

**의존성 없이 정규식 표**를 둔다. 규칙은 gitleaks(MIT, v8.30.1)에서 옮기고 출처를 주석으로 남긴다. 라이브러리(secretlint 등)는 비동기 lint용이라 실시간 가리기에 맞지 않는다.

| 순서 | 대상 |
|---|---|
| 1 | 개인 키 블록(`-----BEGIN … PRIVATE KEY-----` … 끝이 잘려도 끝까지) |
| 2 | URL 안 자격 증명 `scheme://user:pass@` → `scheme://[가림:url-credentials]` |
| 3 | 접두사 토큰: GitHub(`gh[pousr]_`·`github_pat_`), Anthropic(`sk-ant-…`), OpenAI(`sk-…`·`sk-proj-…`), AWS(`AKIA`·`ASIA` 등), Slack(`xox[baprs]-`·`xapp-`), Google(`AIza`), Stripe(`sk_live_` 등) |
| 4 | JWT(`eyJ….eyJ….…`) |
| 5 | `Bearer <값>` |
| 6 | 이름이 `password·passwd·pwd·token·secret·api_key·apikey·access_key` 등인 `이름=값`·`이름: 값`의 값 |

- 바꾼 자리는 `[가림:github-token]`처럼 규칙 이름을 남긴다.
- **가린 뒤에 자른다**(먼저 자르면 접두사 규칙이 조각을 못 잡는다).
- 말풍선 재료뿐 아니라 **이름표의 폴더 이름**에도 적용한다.
- 규칙마다 "가려야 하는 예"와 "비슷하지만 남아야 하는 예"를 테스트로 고정한다(테스트 전략: 가장 촘촘히).

### 4.6 화면 (`apps/web`) [내 판단]

- `lib/office/office-store.ts` — WebSocket 연결·재연결·상태. React 밖 모듈, `subscribe`·`getSnapshot`(바뀔 때만 새 객체). 첫 구독 때 연결, 마지막 구독이 빠지면 잠시 뒤 닫기(StrictMode 대비). WebSocket 생성자는 주입받는다(테스트).
- 재연결: `close`에서만, full jitter `random(0, min(30초, 500ms·2^n))`, 첫 메시지를 받으면 횟수 초기화. 다시 붙으면 스냅샷으로 **교체**.
- `features/event-list/` — 세션(폴더·브랜치)별로 묶은 글 목록. 행: 에이전트(메인 / 서브에이전트 종류), 상태, 활동, 말풍선, 시각, 지연(ms). 연결 상태(연결됨·다시 연결 중) 표시. **모든 글은 React 텍스트로만**(S5 — `dangerouslySetInnerHTML` 없음).
- `vite.config.ts`용 tsconfig를 분리해 `src/`에는 Node 타입이 들어가지 않게 한다(0단계에서 미룬 것). 루트 ESLint의 `globals.node`도 web `src/`에서 뺀다.

### 4.7 저장소 구조 변화

```
hooks/                         ← 새 작업 공간 패키지 @agent-office/hooks (lint·test 대상)
  agent-office-hook.mjs  install.mjs  uninstall.mjs  *.test.ts
packages/shared/src/
  config.ts(+ 홈 폴더 경로)  hook-input.ts  screen.ts  classify.ts  summarize.ts
apps/server/src/
  server.ts  events-route.ts  ws-route.ts  guards.ts  token.ts  redact.ts  state.ts  git-branch.ts
apps/web/src/
  lib/office/office-store.ts  features/event-list/*
```
- `package.json` 스크립트: `hooks:install`·`hooks:uninstall`.
- `engines.node`를 `>=24.15.0`으로 올린다(jsdom 요구, 이 PC는 24.15.0).

## 5. 보안 점검표 (S1~S8)

| 항목 | 이 설계에서 |
|---|---|
| S1 | 서버 127.0.0.1 고정(0단계 그대로), hook도 127.0.0.1로만 보냄 |
| S2 | `/ws` Origin·Host 허용 목록, CORS 헤더 없음 |
| S3 | `/events`: Origin 있으면 거절, JSON만, Zod 검사, 64KiB, **설치별 토큰** |
| S4 | 서버에서 가린 뒤 자름, `tool_response`·`prompt`·`message`·`last_assistant_message`는 스키마에서 버림, `.env*`는 이름만 |
| S5 | 화면은 React 텍스트로만 |
| S6 | 이벤트는 메모리에만. 디스크에는 **토큰·포트·hook 복사본만**(저장소 밖 `~/.agent-office/`) |
| S7 | 새 의존성은 설치 스크립트 없음 확인, 외부 통신 없음 |
| S8 | async 등록·`onFailure` 없음, stdout 없음·종료 0·1.5초 안 종료, `/events` 항상 204, 설치는 확인 후 |

## 6. 테스트

| 대상 | 테스트 |
|---|---|
| `packages/shared` | 12종 입력 검사(모르는 키·모르는 이벤트 버림), `classifyTool` 표 전체, `summarize` 도구별 |
| `apps/server` 가리기 | 규칙별 가려야 하는 예·남아야 하는 예, 가린 뒤 자르기, `.env` |
| `apps/server` 경로 | `app.request`로: Origin 있음·Host 틀림·JSON 아님·토큰 틀림·64KiB 초과·스키마 틀림 → 모두 204이고 상태 안 바뀜, 정상 → 상태 바뀜 |
| `apps/server` 상태 | 상태 규칙 표 전체, 순서 뒤바뀜(Post 먼저), 서브에이전트 생김·없어짐, 30분 정리(가짜 시계) |
| `apps/server` WebSocket | `startServer(0)` + ws 클라이언트: 허용 Origin 연결 → 스냅샷, 다른 Origin·Host → 403, 이벤트 POST → `upsert` 도착 |
| `hooks/` | hook 스크립트를 자식 프로세스로: 서버 꺼짐·응답 없음·정상 → 종료 0, stdout 비어 있음, 1.5초 안. 셸 특수문자 입력도 그대로 전달 |
| `hooks/` 설치기 | 임시 settings로: 빈 파일·기존 hook 있음·이미 설치됨·파싱 실패·Windows 경로 대소문자 → 기대 결과, 제거 후 원래대로 |
| `apps/web` | 스토어(가짜 WebSocket): 스냅샷 교체·upsert·remove·재연결. 목록 렌더링에 `<img onerror>` 글이 글자로만 보임 |
| 수동 | 설치 → 실제 세션 → 목록에 500ms 안에 뜸(지연 칸으로 확인) → 서버 끄고 세션 계속 → 스크린숏. **이벤트 12종이 실제로 오는지·필드 이름이 문서와 같은지**도 이때 확인한다(ADR 002 "1단계에서 실제 세션으로 다시 확인") |

## 7. 🔴 승인 필요

| 항목 | 내용 |
|---|---|
| hook 설치 | `pnpm hooks:install`이 `~/.claude/settings.json`에 12개 이벤트 항목을 더한다(실행은 사용자 확인 뒤). 이 PC의 **모든 Claude Code 세션**(example-repo 포함)이 이벤트를 보낸다 |
| 저장소 밖 파일 | `~/.agent-office/`에 토큰·`server.json`·hook 복사본(이벤트 기록은 없음) |
| 새 의존성 | `zod`(shared·server) · `ws`, `@types/ws`(server) · `@testing-library/react`, `@testing-library/dom`, `jsdom`(web, 테스트) |
| Node 하한 | `engines.node` `>=24.12.0` → `>=24.15.0`(jsdom 요구) |
| git hook | 변경 없음 |

## 8. 남은 판단 (구현자 몫)

- 파일 안의 함수 나누기, 말풍선 문구의 세부 표현, 목록 화면의 모양(2단계에서 다시 그리므로 단순하게).
- 연결 상태 표시 방식, 시각 표기 형식.

## 근거 (1단계 조사, 2026-11-11)

| 주제 | 내용 · 출처 |
|---|---|
| hook | async는 stdout JSON이 다음 턴에 전달되고 timeout 미적용 · exec 형태(`command`+`args`) 지원, Windows는 `.exe`여야 함 · 이벤트별 필드·`notification_type` 14종 · 브랜치 필드 없음 · 이벤트마다 별도 프로세스(순서 보장 없음) — [hooks 문서](https://code.claude.com/docs/en/hooks) |
| 서버 | `@hono/node-server` 2.1.6 `upgradeWebSocket` + `ws`(`noServer`), 업그레이드 앞 미들웨어에서 403 · `hono/body-limit` — 로컬 소스 확인, [Hono body-limit](https://hono.dev/docs/middleware/builtin/body-limit) |
| 계약 | Zod 4.6.7: `z.object` 기본 strip, `discriminatedUnion`, `safeParse` · `zod/mini`는 이득 없음 — [Zod Mini](https://zod.dev/packages/mini) |
| 가리기 | gitleaks v8.30.1 규칙(MIT) — [gitleaks.toml](https://raw.githubusercontent.com/gitleaks/gitleaks/master/config/gitleaks.toml) |
| 토큰 | `randomBytes(32)` base64url, Windows는 파일 모드 무의미 → 사용자 프로필 아래 · pixel-agents도 홈 폴더 토큰 파일 — [Node fs 모드](https://nodejs.org/api/fs.html#file-modes), [pixel-agents](https://github.com/pixel-agents-hq/pixel-agents/blob/main/CLAUDE.md) |
| 화면 | `useSyncExternalStore` 스냅샷은 바뀔 때만 새 객체 · full jitter 재연결 — [React 문서](https://react.dev/reference/react/useSyncExternalStore) |
| 테스트 | Vitest 5.1, `@testing-library/react` 16.3.3(+ `@testing-library/dom` 10.4.2), jsdom 30.1.3(Node ^24.15) |
