# 백엔드 개발 컨벤션 — 로컬 서버 · hook · 이벤트 계약

서버·hook 기술은 [ADR 002](../adr/002-stage-0-stack.md), 데스크톱 앱 기술은 [ADR 003](../adr/003-stage-3-desktop-stack.md)에 있다. 아래는 그 결정과 지켜야 하는 규칙이다. 보안 규칙은 [로컬 데이터 보안](../security/local-data.md)이 우선한다.

---

## 배치

```
hooks/                  ← Claude Code가 실행하는 hook 스크립트(표준 입력 → 서버로 넘기기만) · 설치·제거 스크립트
apps/server/            ← 이벤트 받기 · 검사 · 가리기 · 정규화 · WebSocket 중계
apps/desktop/src/main/  ← 데스크톱 앱 main 프로세스(서버를 안에서 띄움 · 트레이 · 알림 · 창)
apps/web/               ← 화면
packages/shared/        ← 이벤트 계약(hook 원본 이벤트 → 화면용 이벤트)·포트 설정, 앱들의 단일 소스
```

## 이벤트 계약 (`packages/shared`)

- 두 층으로 나눈다.
  - **받는 이벤트**(`hook-input.ts`) — Claude Code hook이 주는 모양. 받는 이벤트 12종(`SessionStart`·`SessionEnd`·`UserPromptSubmit`·`PreToolUse`·`PostToolUse`·`PostToolUseFailure`·`PermissionRequest`·`Notification`·`SubagentStart`·`SubagentStop`·`Stop`·`StopFailure`)과 필드는 [ADR 002](../adr/002-stage-0-stack.md#결정)에 있다. 모르는 필드·모르는 이벤트는 버린다. 도구 입력은 허용된 키(`TOOL_INPUT_KEYS` — `file_path`·`notebook_path`·`path`·`pattern`·`command`·`url`·`query`·`description`·`subagent_type`)의 문자열 값만 남긴다.
  - **화면 이벤트**(`screen.ts`) — 서버가 정규화해 화면에 보내는 모양. 화면은 이것만 안다. 메시지는 `snapshot`(전체 목록)·`upsert`(행 하나)·`remove`(key) 셋이다.
- 화면 행(`AgentView`)에는 캐릭터를 그리는 데 필요한 것만 둔다: `key`, `sessionId`, `agentId`·`agentType`, `folder`(프로젝트 이름)·`branch`, **상태 + 활동**(`status`·`waitingReason`·`activity`, 아래 "상태·활동 분류"), `bubble`(가린 뒤 말풍선 글), `updatedAt`, `latencyMs`(hook이 보낸 시각 헤더 `x-agent-office-sent-at`과 받은 시각의 차, 없으면 `null`).
- `session_id`·`agent_id`는 **128자 이하**(`HOOK_ID_MAX`, `hook-input.ts`)다. 넘으면 다른 계약 위반과 같이 버리고 버린 수 `schema`로 센다. 글자 모양은 묶지 않는다(형식이 바뀌면 이벤트를 전부 잃는 쪽이 더 나쁨). 서버의 화면 표시 자르기 `ID_MAX`도 이 상수를 쓴다. `tool_use_id`·`cwd`·`agent_type`·`tool_name`에는 길이 상한이 없다.
- 계약을 바꾸는 작업은 동시에 하나만 한다(병렬 규칙). 바꾸면 web·server 테스트를 같이 돌린다.

### 상태·활동 분류

캐릭터 하나는 언제나 **상태 하나 + 활동 하나**를 갖는다([PRD](../prd.md#2-상태활동--행동), ADR 002).

- **상태**(5): `working`·`waiting`·`done`·`idle`·`failed`. `waiting`은 이유(`permission`·`question`)를 같이 둔다.
- **활동**(10, `status = working`일 때만): `think`·`read`·`search`·`fetch`·`edit`·`delete`·`execute`·`send`·`delegate`·`other`. 이름은 ACP `ToolKind`를 그대로 쓰고 `send`·`delegate`만 더했다.
- **도구 → 분류**는 `packages/shared`의 순수 함수 하나(`classify.ts`)로 한다. 순서: ① 내장 도구는 직접 적은 표 → ② MCP 도구(`mcp__<서버>__<도구>`)는 이름의 동사 규칙(`send|post|reply|publish|invite|pay`→`send`, `delete|remove`→`delete`, `create|update|write|edit`→`edit`, `search|find|query`→`search`, `get|list|read`→`read`) → ③ `other`. **Bash는 명령 내용을 보지 않고 언제나 `execute`** — 명령 원문 해석은 비밀값·오판 위험이 크다.
  - MCP 동사 규칙은 이름을 `_`·`-`·대문자 경계로 나눈 **단어 단위**로 맞춘다(글자가 포함되는 것만으로는 안 됨 — `edit`이 다른 단어 중간 글자와 맞으면 안 된다). 나눈 단어를 앞에서부터 보고 **처음 동사 규칙에 맞는 단어**를 쓴다.
  - 내장 표·MCP 동사 표 조회는 모두 `Object.hasOwn`으로 **자기 키로만** 한다 — `표[이름]`처럼 그냥 색인하면 프로토타입까지 찾아 `constructor`·`toString` 같은 도구 이름에 함수를 낸다.
- 이 표 전체는 Zod 스키마 + 단위 테스트(`classify.test.ts`)로 고정한다.

## 서버

서버는 **Hono + `@hono/node-server` 2 + `ws`**(Node에 WebSocket 서버가 내장되어 있지 않다). 계약 검사는 **Zod 4**. 실행은 Node 내장 TS 형 제거(`node src/main.ts`).

- `127.0.0.1`에만 바인딩한다(보안 S1). **호스트는 코드에 고정**(`HOST`, `packages/shared`의 `config.ts`)하고 환경 변수로 바꿀 수 없다. 포트만 같은 설정 모듈에서 읽고(기본 서버 **4280**·화면 **4281**) 환경 변수(`AGENT_OFFICE_SERVER_PORT`·`AGENT_OFFICE_WEB_PORT`, 1~65535 정수)로 덮을 수 있다.
- `startServer(port, options?): Promise<RunningServer>` 함수로 둔다(`apps/server/src/server.ts`) — 포트를 주입받게 해서 데스크톱 앱이 같은 함수를 그대로 가져다 쓴다. `options`: `getToken`(hook 쓰기 토큰 공급자) · `webPorts`(허용 `Origin`의 화면 포트 목록, 기본 `[DEFAULT_PORTS.web]` — 개발 모드는 Vite 포트, 앱 모드는 서버 자신의 포트 하나) · `readToken`(주어지면 `/ws`가 쿼리 `token`으로 이 값을 요구한다, Origin·Host 검사 **뒤에** 상수 시간 비교) · `staticDir`(주어지면 그 폴더(빌드된 화면)를 `/`에 내보낸다, `/events`·`/ws`와 겹치지 않게 뒤에 등록). `RunningServer`는 `host`·`port`·`close()`에 더해 `subscribe(listener: (agents: readonly AgentView[]) => void): () => void`를 내보낸다 — 등록 즉시 지금 목록으로 한 번, 그 뒤 화면에 보내는 것과 같은 시점(이벤트·sweep)에 바뀐 뒤 전체 목록(이미 가린 `AgentView`의 얼린 복사본)으로 부른다. 리스너 예외는 고정 문구 한 줄만 남기고 계속 돈다. 데스크톱 앱의 트레이·알림이 WS를 한 번 더 열지 않고 이 API로 같은 프로세스에서 상태를 받는다.
- 패키지 내보내기(`exports`): `.`(`startServer`·`RunningServer`) · `./token`(hook 쓰기 토큰 — `createTokenProvider`·`agentOfficeHome`·`tokenMatches`) · `./read-token`(`createReadToken`·`readTokenMatches`·`pickReadToken`) — 데스크톱 앱이 import하는 범위만 연다.
- 단독 실행(`apps/server/src/main.ts`, `pnpm dev`가 띄움)은 홈 폴더(`AGENT_OFFICE_HOME`, 없으면 `~/.agent-office`)의 `token`을 hook 쓰기 토큰으로 쓰고, 읽기 토큰은 환경 변수 `AGENT_OFFICE_READ_TOKEN`(`scripts/dev.mjs`가 실행마다 만들어 Vite 프록시와 나눠 씀)에서 받는다. 그 값이 소문자 hex 64자가 아니면 스스로 난수를 만든다(아무도 못 붙는 안전한 쪽). 토큰 값은 로그에 쓰지 않는다.
- 경로는 이벤트 받기(`POST /events`, hook 전용 — 보안 S3)와 화면 연결(`GET /ws`, WebSocket — 보안 S2) 둘이고, `staticDir`가 있으면 그 뒤에 정적 서빙 경로(`GET /*`)가 더해진다.
- `/events`는 **항상 본문 없는 `204`**로 답한다. 받은 이벤트 내용이 무엇이든 응답은 같다 — 응답 본문이 Claude Code에 결정으로 읽힐 수 있어서다(보안 S8). 경비는 순서대로 적용한다(걸리면 바로 204): `Origin` 있으면 거절(S3) → `Host` 검사(S2) → `Content-Type: application/json`만(매개변수는 떼고 대소문자 무시, 접두사만 같은 값은 거절) → 설치별 토큰(`Authorization: Bearer <토큰>`, 양쪽 sha256 뒤 `timingSafeEqual`) → 본문 크기 상한(**1MiB**) → `JSON.parse` → 계약 스키마(모르는 필드·이벤트는 버림) → 상태 정규화(말풍선 재료 만들기) → 비밀값 가리기·자르기 → 메모리 상태 갱신 → WebSocket 중계. 어느 단계에서 막혀도 이유는 화면이 아니라 서버 메모리의 **횟수로만** 센다(요청 내용은 세지 않는다). 1분마다(sweep 주기) 버린 것이 있을 때만 이유별 횟수를 콘솔에 한 줄 남긴다(`버린 이벤트(지난 1분): origin 1, token 3` 꼴, `DropReason` 선언 순서 — `origin`·`host`·`content-type`·`token`·`body-limit`·`json`·`schema`·`ws-token`) — 요청 본문·헤더 값은 세지도 남기지도 않는다.
- hook 쓰기 토큰은 서버가 만들지 않는다(만드는 곳은 설치기 하나). 공급자(`createTokenProvider`)는 값을 찾기 전까지만 요청마다 `token` 파일을 다시 읽고, 찾은 뒤에는 캐시한 값을 쓴다 — 서버를 먼저 켜고 나중에 설치해도 재시작 없이 다음 요청부터 인식한다. 토큰이 없으면 모든 이벤트를 버린다.
- 상태는 메모리에만 둔다(보안 S6). 세션·에이전트가 일정 시간 조용하면 정리한다 — **30분**(working·idle만 있는 세션). 세션의 행 중 하나라도 `waiting`·`done`·`failed`(사용자가 봐야 하는 상태)면 그 세션은 **12시간**(마지막 이벤트 기준)으로 늘려서, 터미널을 그냥 닫은 경우에도 승인 대기·끝난 표시가 쉽게 안 사라지게 한다. 정리(sweep)는 **60초**마다 돈다.
- **승인 순서 가드**: `PermissionRequest`·`Notification(permission_prompt)`이 도구 시작(`PreToolUse`)보다 먼저 오면, 그 뒤 **2초**(`PERMISSION_PRE_GRACE_MS`) 안에 오는 같은 도구의 `PreToolUse`가 "기다림" 상태를 덮지 못하게 막는다. `Notification(permission_prompt)`은 이벤트에 도구 이름이 없어 **이름 없는 가드**(어떤 `PreToolUse`든 막음)를 건다.
  - **병렬 도구**: 가드에 도구 이름 X가 있는데 다른 이름 도구의 `PostToolUse`·`PostToolUseFailure`가 오면, "끝남" 기억(`finishedTools`, 60초)만 남기고 상태·말풍선은 그대로 둔다. `PermissionRequest`에는 `tool_use_id`가 없어 같은 이름 도구 둘(Bash 둘)은 가를 수 없다 — 그 Post는 기다림을 푼다(받아들인 한계: 끝났는데 남는 쪽보다 안전).
  - **가드가 지워지는 때**: 같은 이름 Post(이름 없는 가드면 아무 Post), `UserPromptSubmit`·`Stop`·`SessionEnd`, `SubagentStop`·30분/12시간 정리(행과 함께). grace(2초) 밖이거나 다른 이름이라 막지 못한 `PreToolUse`가 행을 기다림 밖(`working`)으로 바꿀 때도 지운다 — 거절(Post 없음) 뒤 남은 가드가 무관한 도구의 Post를 계속 삼키지 않게. 행이 여전히 기다림이면(`AskUserQuestion`) 남긴다.
  - **60초 정리(sweep)**는 grace가 지난 가드라도 그 key 행이 아직 `waiting`이면 남긴다 — 승인 창이 몇 분 떠 있어도 보호가 이어진다. 행이 기다림을 벗어나는 길은 모두 가드를 직접 지우므로, 정리에 남는 가드는 "아직 기다리는 중"뿐이다.
  - 한계: 기다림 중 grace 밖에서 온 다른 이름 `PreToolUse`는 기다림을 덮는다(병렬 Pre는 보통 grace 안에 온다).
- **늦게 오는 이벤트 방어**: `SubagentStop`으로 지운 key, `SessionEnd`로 지운 세션은 그 뒤 **60초**(`ENDED_MEMORY_MS`) 동안 늦게 온 이벤트가 행을 다시 만들지 못하게 기억한다. 행 없이 온 `SubagentStop`(이벤트 하나 없이 끝난 서브에이전트 등)도 key를 기억한다(화면 메시지는 없음). 단 `agent_id`가 있을 때만이다 — 없으면 key가 메인 세션 자신이라 메인 이벤트를 60초 숨기게 된다. `agent_id` 없는 `SubagentStop`은 행이 있으면 지우기만 한다. `SessionStart`는 사람이 다시 실행해야 오므로(`/clear`·`--resume`이 같은 `session_id`를 재사용해도) 이 기억을 바로 푼다 — 끝난 세션인데 새로 시작한 세션이 최대 60초 안 보이는 일이 없게.
- **상태 뜻**(말풍선 고정 문구는 `state.ts`의 `BUBBLE`):
  - `Notification(idle_prompt)`(응답을 끝낸 지 60초, 입력 없음)은 `done`으로 본다 — 이미 `done`·`failed`면 덮지 않는다.
  - 끝남 말풍선은 `Stop`·`Notification(idle_prompt)` 둘 다 **"다 했어요, 다음은?"**(`BUBBLE.done`). 생각 중(`think`) 말풍선은 **빈 글**(`BUBBLE.think = ""` — 화면은 생각 구름 아이콘만 보인다). 쉼(`idle`)은 "쉬는 중".
  - 승인 기다림 말풍선은 "승인 기다림: <도구>"(도구 이름을 못 찾으면 "승인 기다림"), `PermissionRequest(ExitPlanMode)`는 "계획 승인 기다림". `PermissionRequest(AskUserQuestion)`은 `PreToolUse(AskUserQuestion)`과 같은 질문 갈래다 — `waitingReason: "question"`, 말풍선 "답을 기다림"(`BUBBLE.question`).
  - `StopFailure`는 `failed`, 말풍선 `막힘: <error>`(화면이 알려진 오류 종류만 한국어로 바꾼다 — [화면 규칙](../frontend/conventions.md)).
  - `done`·`failed` 뒤 늦게 온 `PostToolUse`·`PostToolUseFailure`는 "끝남" 기억만 남기고 상태를 바꾸지 않는다(새 차례는 항상 `UserPromptSubmit`으로 시작해 안전하다).
- **명령 말풍선**(`packages/shared`의 `summarizeTool`): `Bash`·`PowerShell`은 도구 입력의 `description` **첫 줄**(앞뒤 공백 뺌)을 그대로 쓴다 — 꼬리 "실행 중"을 붙이지 않는다(이미 동사구). description이 없거나, 비었거나, 서식 문자·기본 무시 문자·제어 문자·공백뿐이면(가리기에서 지워져 빈 말풍선이 되지 않게) `<명령 첫 줄> 실행 중`. 판단 정규식은 `/[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Cc}]/gu`(`FORMAT_CHARS_RE`)이고, 지운 뒤 `trim()`해 비었는지만 본다. 말풍선 글은 원래 description 첫 줄 그대로다. 영어로 와도 번역하지 않는다. 이 글도 가리기·자르기를 지나고, 한계는 [보안 S4](../security/local-data.md#s4-비밀값-가리기). 승인 기다림 말풍선은 description을 쓰지 않는다.
- `/ws`는 Origin·Host 검사를 먼저 하고(틀리면 403, 세지 않음), 통과한 **뒤에만** 읽기 토큰을 본다(남의 웹사이트가 보낸 요청은 토큰 이유로 세지 않는다) — 틀리거나 없으면 403, 버린 횟수는 `DropReason`의 `ws-token`으로 센다(토큰 값은 세지도 남기지도 않는다).
- 화면이 새로 연결하면 지금 상태(`snapshot`)를 먼저 보내고, 그 뒤 `upsert`·`remove`를 이어 보낸다. 화면이 보내는 메시지는 무시한다(받는 크기 상한 1024바이트).
- 받는 쪽이 느려도 서버가 쌓아 두지 않는다 — 연결의 `bufferedAmount`가 **1MiB**를 넘으면 그 연결을 `close(1013)`로 끊는다(화면이 다시 붙으면 `snapshot`부터 받는다). **30초**마다 ping을 보내고, 지난 ping에 pong이 없던 연결은 `terminate()`한다(`ws-hub.ts`).
- 화면으로 나가는 표시 필드(`branch`·`agentId`·`agentType`·`sessionId`·말풍선·`folder`)는 모두 `redactAndTruncate`(가린 뒤 자르기 — 말풍선·`folder`·`branch`는 80자 `BUBBLE_MAX`, ID는 128자 `ID_MAX`)를 거친다. 다만 `key`(내부 맵 색인)는 **원래 값**으로 계산한다 — 표시용 가리기가 같은 세션·에이전트를 다른 행으로 쪼개면 안 된다.
- 정적 서빙(`staticDir`)은 `Host` 검사(S2)를 거치고 `X-Content-Type-Options: nosniff`·`Cache-Control: no-cache`·`Content-Security-Policy: frame-ancestors 'none'`을 붙인다. `:`가 든 경로(NTFS 대체 스트림·드라이브 문자)는 404다. 폴더 밖 파일은 `@hono/node-server`의 URL 정규화·`serveStatic`의 경로 거절·`path.join(root, …)` 세 단계로 막는다(`app-static.test.ts`·`server-static.test.ts`).

### 프로젝트 이름(`folder`)

`AgentView.folder`는 폴더 하나가 아니라 **프로젝트**(저장소) 이름이다 — worktree·하위 폴더에서 돈 세션도 같은 이름으로 묶여 화면에서 같은 팀 구역에 앉는다(`apps/server/src/project-name.ts`). `cwd`에서 처음 맞는 것을 쓴다:

1. 이 저장소가 쓰는 worktree 구조 — 경로 조각에 `<저장소>/.claude/worktrees/<이름>` 꼴(`.claude`·`worktrees`는 대소문자 무시)이 끼어 있으면 `<저장소>` 이름.
2. `.git`을 위로 찾은 저장소 이름(`locateGit`, `git-branch.ts`) — worktree(`gitdir: <X>/.git/worktrees/<이름>`, 구분자 `/`·`\` 섞여도 됨)는 `<X>` 이름, 서브모듈(`gitdir: ../.git/modules/x`)처럼 다른 꼴이면 `.git`이 있는 폴더 이름.
3. `cwd`의 마지막 조각(`.git`도 없을 때).

`locateGit`은 UNC 경로(`\\host\share\...`)·Windows 장치 경로(`\\?\...`)나 `gitdir:`이 그 꼴이면 **fs를 건드리지 않고 `null`**을 돌려준다(SMB 네트워크 접속으로 멈추는 것을 막음 — S7) — 그런 cwd는 ③(마지막 조각)으로 떨어진다. `cwd` 길이가 Windows 최대 경로(**32767**)를 넘어도 같다. 결과는 `redactAndTruncate`를 거쳐 화면으로 나간다(S4). ②는 브랜치 읽기와 **같은 30초 캐시 판**(`createBranchReader`, 상한 **256**개)을 써서(`server.ts`가 만들어 넘김) 화면 행마다 `.git`을 다시 읽지 않는다.

## hook 스크립트

**백그라운드 명령형 hook**(설정에 `async: true`) + 빌드 없이 그대로 도는 순수 JS(`.mjs`), 의존성 없음([ADR 002](../adr/002-stage-0-stack.md)).

- 표준 입력을 바이트 그대로 읽어(상한 1MiB — 넘으면 보내지 않고 끝), 홈 폴더(`AGENT_OFFICE_HOME`, 없으면 `~/.agent-office`)의 `token`(설치별 비밀 토큰)과 `server.json`(`port`)을 읽고, `127.0.0.1:<port>/events`에 `Authorization: Bearer <토큰>`·`x-agent-office-sent-at: <보낸 시각>` 헤더를 붙여 POST한다(보안 S3). 토큰이나 포트를 못 읽으면 보내지 않고 끝난다.
- **`fetch`가 아니라 `node:http`의 `http.request`**를 쓴다 — `fetch`는 기본으로 3xx를 따라가고(`redirect: "follow"`) 프록시 환경 변수를 탈 수 있어, 둘 다 요청이 `127.0.0.1` 밖으로 나갈 길이 될 수 있다(S1·S7). `http.request`는 리다이렉트를 따라가지 않고, `agent: false`로 프록시도 타지 않는다. 응답 본문은 읽지 않고 버린다.
- 요청 자체는 `AbortSignal.timeout(700)`(`REQUEST_TIMEOUT_MS`)으로 끊고, 그와 별개로 **시작 즉시 1.5초 워치독**(`WATCHDOG_MS`, `setTimeout(() => process.exit(0), 1500).unref()`)을 걸어 무슨 일이 있어도 1.5초 안에 끝낸다. 예외도 잡아 조용히 끝낸다. stdout·stderr 없음, **항상 종료 코드 0**(보안 S8).
- 받은 입력 내용을 해석·실행하거나 셸에 끼워 넣지 않는다. 표준 입력을 그대로 넘기기만 한다 — 가리는 일은 hook이 아니라 서버가 한다.
- Windows에서 셸 차이를 피하려고 **셸을 거치지 않는 실행 형태**로 등록한다 — 핸들러는 `{ type: "command", command: <node 실행 파일>, args: [<hook.mjs 절대 경로>], async: true }`이고 matcher·`timeout`·`onFailure`는 두지 않는다.
- `onFailure: "block"`을 쓰지 않는다(보안 S8) — hook은 관찰만 한다.
- **설치**(`hooks/install.mjs`, `pnpm hooks:install`): `~/.claude/settings.json`에 위 12개 이벤트마다 핸들러를 넣는다. 바뀔 이벤트·핸들러·홈 폴더에 만들 파일을 먼저 보여 주고 확인(`y`)을 받는다(`--yes`면 묻지 않음). settings.json이 JSON으로 안 읽히거나 `hooks` 구조가 예상과 다르면 손대지 않고 끝낸다. 우리 핸들러인지는 `args[0]` 경로를 정규화(`\`→`/`, 대소문자 무시)해 가린다 — 재설치 때 중복 항목이 쌓이지 않는다. settings.json과 hook 복사본은 같은 폴더 임시 파일 → rename으로 원자적으로 쓴다.
- 설치는 홈 폴더(`~/.agent-office/`, 권한 `0o700`)에 표시 파일 `.agent-office-home`, `token`(없을 때만 32바이트 난수, `0o600`), `server.json`(`{ "port": <서버 포트> }` — `AGENT_OFFICE_SERVER_PORT`, 없으면 4280), hook 스크립트 복사본 `hook.mjs`를 만든다. settings.json은 저장소가 아니라 이 복사본을 가리킨다 — 저장소 코드를 고치는 중에도 실행 중인 hook이 바뀌지 않는다.
- **제거**(`hooks/uninstall.mjs`, `pnpm hooks:uninstall`)는 우리 핸들러만 뺀다. `--purge`는 표시 파일이 있는 폴더에서만 아는 파일(`token`·`server.json`·`hook.mjs`·표시 파일)을 지운다 — 표시 파일이 없으면 다른 폴더로 보고 지우지 않는다.

## 데스크톱 앱 main (`apps/desktop/src/main`)

- 서버를 앱 프로세스 안에서 `startServer`로 띄운다(`server-host.ts`) — 포트 `127.0.0.1:4280`(`APP_PORT = DEFAULT_PORTS.server`), `webPorts: [4280]`, 빌드된 화면을 `staticDir`로, hook 쓰기 토큰은 hook 홈 폴더의 `token`, `/ws` 읽기 토큰은 실행마다 `createReadToken()`으로 만들어 메모리에만 둔다. 포트를 다른 프로그램이 쓰고 있으면(`EADDRINUSE`) 그 상태를, 그 밖의 실패는 고정 문구("서버를 시작하지 못했어요")만 트레이에 보인다 — 오류 원문(경로 등)은 넣지 않는다.
- 트레이·알림은 `RunningServer.subscribe`로 상태를 받는다. 알림 본문은 고정 문구 + 수만 담는다(보안 S6).
- 앱 설정은 Electron `userData`의 `settings.json`(`notifyWaiting`·`notifyDone`·`openAtLogin`)·`window-state.json`(창 위치·크기·항상 위)에만 두고, 이벤트 내용은 쓰지 않는다(보안 S6).
- 앱 보안 설정(CSP, 원격 디버깅 스위치 차단, 맞춤법 검사기 끄기, fuses)은 `app-security.ts`·`window.ts`·`electron-builder.yml`에 있다(보안 S2·S7).

## 코드

- TypeScript strict, `any` 금지. 꼭 넓게 받아야 하는 곳(hook 원본 JSON)은 `unknown`으로 받아 계약 스키마로 좁힌다.
- 환경 설정(포트 등)은 설정 모듈(`packages/shared`의 `config.ts`) 한 곳에서 읽는다.
