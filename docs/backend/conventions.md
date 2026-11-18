# 백엔드 개발 컨벤션 — 로컬 서버 · hook · 이벤트 계약

서버·hook 기술은 0단계에서 정했다([ADR 002](../adr/002-stage-0-stack.md)). 아래는 그 결정과 지켜야 하는 규칙이다. 보안 규칙은 [로컬 데이터 보안](../security/local-data.md)이 우선한다.

---

## 배치

```
hooks/            ← Claude Code가 실행하는 hook 스크립트 (표준 입력 → 서버로 넘기기만)
apps/server/      ← 이벤트 받기 · 검사 · 가리기 · 정규화 · WebSocket 중계
apps/web/         ← 화면
packages/shared/  ← 이벤트 계약 (hook 원본 이벤트 → 화면용 이벤트), 두 앱의 단일 소스
```

## 이벤트 계약 (`packages/shared`)

- 두 층으로 나눈다.
  - **받는 이벤트** — Claude Code hook이 주는 모양. [ADR 002](../adr/002-stage-0-stack.md#결정) §hook 이벤트에 받는 이벤트 이름·필드를 적었다. 1단계에서 실제 세션으로 다시 확인했고, 12종 중 10종은 실제로 왔다(`PermissionRequest`·`StopFailure`는 아직 못 봄 — [로드맵](../roadmap.md)). 모르는 필드·모르는 이벤트는 버린다.
  - **화면 이벤트** — 서버가 정규화해 화면에 보내는 모양. 화면은 이것만 안다.
- 화면 이벤트에는 캐릭터를 그리는 데 필요한 것만 둔다: 세션 ID, 에이전트 ID·종류, **상태 + 활동**(아래 "상태·활동 분류"), 말풍선 글(가린 뒤), 시각.
- `session_id`·`agent_id`는 **128자 이하**(`HOOK_ID_MAX`, `hook-input.ts`, 7단계)다. 넘으면 다른 계약 위반과 같이 버리고 버린 수 `schema`로 센다. 글자 모양은 묶지 않는다(형식이 바뀌면 이벤트를 전부 잃는 쪽이 더 나쁨). 서버의 화면 표시 자르기 `ID_MAX`도 이 상수를 쓴다. `tool_use_id`·`cwd`·`agent_type`·`tool_name`에는 길이 상한이 없다.
- 계약을 바꾸는 작업은 동시에 하나만 한다(병렬 규칙). 바꾸면 web·server 테스트를 같이 돌린다.

### 상태·활동 분류

캐릭터 하나는 언제나 **상태 하나 + 활동 하나**를 갖는다([PRD](../prd.md#2-상태활동--행동), ADR 002).

- **상태**(5): `working`·`waiting`·`done`·`idle`·`failed`. `waiting`은 이유(`permission`·`question`)를 같이 둔다.
- **활동**(10, `status = working`일 때만): `think`·`read`·`search`·`fetch`·`edit`·`delete`·`execute`·`send`·`delegate`·`other`. 이름은 ACP `ToolKind`를 그대로 쓰고 `send`·`delegate`만 더했다.
- **도구 → 분류**는 `packages/shared`의 순수 함수 하나로 한다. 순서: ① 내장 도구는 직접 적은 표 → ② MCP 도구(`mcp__<서버>__<도구>`)는 이름의 동사 규칙(`send|post|reply|publish|invite|pay`→`send`, `delete|remove`→`delete`, `create|update|write|edit`→`edit`, `search|find|query`→`search`, `get|list|read`→`read`) → ③ `other`. **Bash는 명령 내용을 보지 않고 언제나 `execute`** — 명령 원문 해석은 비밀값·오판 위험이 크다.
  - MCP 동사 규칙은 이름을 `_`·`-`·대문자 경계로 나눈 **단어 단위**로 맞춘다(글자가 포함되는 것만으로는 안 됨 — `edit`이 다른 단어 중간 글자와 맞으면 안 된다). 나눈 단어를 앞에서부터 보고 **처음 동사 규칙에 맞는 단어**를 쓴다.
  - 내장 표·MCP 동사 표 조회는 모두 `Object.hasOwn`으로 **자기 키로만** 한다 — `표[이름]`처럼 그냥 색인하면 프로토타입까지 찾아 `constructor`·`toString` 같은 도구 이름에 함수를 낸다.
- 이 표 전체를 1단계에서 Zod 스키마 + 단위 테스트로 고정한다.

## 서버

서버는 **Hono + `@hono/node-server` 2 + `ws`**(Node에 WebSocket 서버가 내장되어 있지 않다). 계약 검사는 **Zod 4**(1단계에서 설치). 실행은 Node 내장 TS 형 제거.

- `127.0.0.1`에만 바인딩한다(보안 S1). **호스트는 코드에 고정**하고 환경 변수로 바꿀 수 없다. 포트만 `packages/shared`의 설정 모듈에서 읽고 환경 변수(`AGENT_OFFICE_SERVER_PORT`·`AGENT_OFFICE_WEB_PORT`)로 덮을 수 있다.
- `startServer(port, options?): Promise<RunningServer>` 함수로 둔다(`apps/server/src/server.ts`) — 포트를 주입받게 해서, 3단계 데스크톱 앱(Electron)이 같은 함수를 그대로 가져다 쓴다. `options`: `getToken`(hook 쓰기 토큰 공급자) · `webPorts`(허용 `Origin`의 화면 포트 목록, 기본 `[DEFAULT_PORTS.web]` — 개발 모드는 Vite 포트, 앱 모드는 서버 자신의 포트 하나) · `readToken`(주어지면 `/ws`가 쿼리 `token`으로 이 값을 요구한다, Origin·Host 검사 **뒤에** 상수 시간 비교) · `staticDir`(주어지면 그 폴더(빌드된 화면)를 `/`에 내보낸다, `/events`·`/ws`와 겹치지 않게 뒤에 등록). `RunningServer`는 `host`·`port`·`close()`에 더해 `subscribe(listener: (agents: readonly AgentView[]) => void): () => void`를 내보낸다(3단계) — 등록 즉시 지금 목록으로 한 번, 그 뒤 화면에 보내는 것과 같은 시점(이벤트·sweep)에 바뀐 뒤 전체 목록(이미 가린 `AgentView`의 얼린 복사본)으로 부른다. 데스크톱 앱의 트레이·알림이 WS를 한 번 더 열지 않고 이 API로 같은 프로세스에서 상태를 받는다.
- 패키지 내보내기(`exports`): `.`(`startServer`·`RunningServer`) · `./token`(hook 쓰기 토큰 — `createTokenProvider`·`agentOfficeHome`·`tokenMatches`) · `./read-token`(`createReadToken`·`readTokenMatches`) — 데스크톱 앱이 import하는 범위만 연다.
- 경로는 두 개로 시작한다 — 이벤트 받기(`POST /events`, hook 전용 — 보안 S3)와 화면 연결(WebSocket — 보안 S2). 3단계부터 `staticDir`가 있으면 그 뒤에 정적 서빙 경로가 더해진다(위).
- `/events`는 **항상 본문 없는 `204`**로 답한다. 받은 이벤트 내용이 무엇이든 응답은 같다 — 응답 본문이 Claude Code에 결정으로 읽힐 수 있어서다(보안 S8). 경비는 순서대로 적용한다(걸리면 바로 204): `Origin` 있으면 거절(S3) → `Host` 검사(S2) → `Content-Type: application/json`만 → 설치별 토큰 → 본문 크기 상한(**1MiB**) → `JSON.parse` → 계약 스키마(모르는 필드·이벤트는 버림) → 상태 정규화(말풍선 재료 만들기) → 비밀값 가리기·자르기 → 메모리 상태 갱신 → WebSocket 중계. 어느 단계에서 막혀도 이유는 화면이 아니라 서버 메모리의 **횟수로만** 센다(요청 내용은 세지 않는다). 1분마다(sweep 주기) 버린 것이 있을 때만 이유별 횟수를 콘솔에 한 줄 남긴다(`버린 이벤트(지난 1분): origin 1, token 3` 꼴, `DropReason` 선언 순서로 늘어놓는다) — 요청 본문·헤더 값은 세지도 남기지도 않는다.
- 상태는 메모리에만 둔다(보안 S6). 세션·에이전트가 일정 시간 조용하면 정리한다 — **30분**(working·idle만 있는 세션). 세션의 행 중 하나라도 `waiting`·`done`·`failed`(사용자가 봐야 하는 상태)면 그 세션은 **12시간**(마지막 이벤트 기준)으로 늘려서, 터미널을 그냥 닫은 경우에도 승인 대기·끝난 표시가 쉽게 안 사라지게 한다.
- **승인 순서 가드**: `PermissionRequest`·`Notification(permission_prompt)`이 도구 시작(`PreToolUse`)보다 먼저 오면, 그 뒤 **2초** 안에 오는 같은 도구의 `PreToolUse`가 "기다림" 상태를 덮지 못하게 막는다. `Notification(permission_prompt)`은 이벤트에 도구 이름이 없어 **이름 없는 가드**(어떤 `PreToolUse`든 막음)를 건다. 가드는 같은 도구의 `PostToolUse`(또는 이름 없는 가드면 아무 `PostToolUse`)·`UserPromptSubmit`·`Stop`에서 풀린다.
  - **병렬 도구**(7단계): 가드에 도구 이름 X가 있는데 다른 이름 도구의 `PostToolUse`·`PostToolUseFailure`가 오면, "끝남" 기억(`finishedTools`)만 남기고 상태·말풍선은 그대로 둔다. `PermissionRequest`에는 `tool_use_id`가 없어 같은 이름 도구 둘(Bash 둘)은 가를 수 없다 — 그 Post는 기다림을 푼다(받아들인 한계: 끝났는데 남는 쪽보다 안전).
  - **가드가 지워지는 때**: 같은 이름 Post, `UserPromptSubmit`·`Stop`·`SessionEnd`, `SubagentStop`·30분/12시간 정리(행과 함께). grace(2초) 밖이거나 다른 이름이라 막지 못한 `PreToolUse`가 행을 기다림 밖(`working`)으로 바꿀 때도 지운다 — 거절(Post 없음) 뒤 남은 가드가 무관한 도구의 Post를 계속 삼키지 않게. 행이 여전히 기다림이면(`AskUserQuestion`) 남긴다.
  - **60초 정리(sweep)**는 grace가 지난 가드라도 그 key 행이 아직 `waiting`이면 남긴다(7단계) — 승인 창이 몇 분 떠 있어도 보호가 이어진다. 행이 기다림을 벗어나는 길은 모두 가드를 직접 지우므로, 정리에 남는 가드는 "아직 기다리는 중"뿐이다.
  - 한계: 기다림 중 grace 밖에서 온 다른 이름 `PreToolUse`는 기다림을 덮는다(병렬 Pre는 보통 grace 안에 온다).
- **늦게 오는 이벤트 방어**: `SubagentStop`으로 지운 key, `SessionEnd`로 지운 세션은 그 뒤 **60초** 동안 늦게 온 이벤트가 행을 다시 만들지 못하게 기억한다. 7단계부터 행 없이 온 `SubagentStop`(이벤트 하나 없이 끝난 서브에이전트 등)도 key를 기억한다(화면 메시지는 없음). 단 `agent_id`가 있을 때만이다 — 없으면 key가 메인 세션 자신이라 메인 이벤트를 60초 숨기게 된다. `agent_id` 없는 `SubagentStop`은 행이 있으면 지우기만 한다. `SessionStart`는 사람이 다시 실행해야 오므로(`/clear`·`--resume`이 같은 `session_id`를 재사용해도) 이 기억을 바로 푼다 — 끝난 세션인데 새로 시작한 세션이 최대 60초 안 보이는 일이 없게.
- **상태 뜻**: `Notification(idle_prompt)`(응답을 끝낸 지 60초, 입력 없음)은 `done`으로 본다 — 이미 `done`·`failed`면 덮지 않는다. `PermissionRequest(ExitPlanMode)`는 말풍선 "계획 승인 기다림"(다른 도구는 "승인 기다림: <도구>"). `PermissionRequest(AskUserQuestion)`은 `PreToolUse(AskUserQuestion)`과 같은 질문 갈래다 — `waitingReason: "question"`, 말풍선 "답을 기다림"(`BUBBLE.question`, 7단계 — bypass 모드에서도 이 이벤트가 와서 그 전엔 "승인 기다림: AskUserQuestion"이었다). `done`·`failed` 뒤 늦게 온 `PostToolUse`·`PostToolUseFailure`는 "끝남" 기억만 남기고 상태를 바꾸지 않는다(새 차례는 항상 `UserPromptSubmit`으로 시작해 안전하다). 끝남 말풍선은 `Stop`·`Notification(idle_prompt)` 둘 다 같은 문구 **"다 했어요, 다음은?"**(`BUBBLE.done`, 4단계 — 이전엔 "끝났어요"). 생각 중(`think`) 말풍선은 **빈 글**(`BUBBLE.think = ""`, 6단계 — 화면은 생각 구름 아이콘만 보인다).
- **명령 말풍선**(6단계, `packages/shared`의 `summarizeTool`): `Bash`·`PowerShell`은 도구 입력의 `description` **첫 줄**(앞뒤 공백 뺌)을 그대로 쓴다 — 꼬리 "실행 중"을 붙이지 않는다(이미 동사구). description이 없거나, 비었거나, 서식 문자·기본 무시 문자·제어 문자·공백뿐이면(가리기에서 지워져 빈 말풍선이 되지 않게) 지금처럼 `<명령 첫 줄> 실행 중`. 판단 정규식은 `/[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Cc}]/gu`(`FORMAT_CHARS_RE`, 7단계 — 6단계는 `\p{Cf}`만이라 U+3164 한글 채움뿐이면 빈 말풍선)이고, 지운 뒤 `trim()`해 비었는지만 본다. 말풍선 글은 원래 description 첫 줄 그대로다. `description`은 원래 hook 입력 요약(`TOOL_INPUT_KEYS`, `hook-input.ts`)에 있어 계약 모양은 그대로다. 영어로 와도 번역하지 않는다. 이 글도 가리기·자르기를 지나고, 한계는 [보안 S4](../security/local-data.md#s4-비밀값-가리기). 승인 기다림 말풍선(`승인 기다림: <도구>`)은 description을 쓰지 않는다.
- `/ws`는 Origin·Host 검사를 통과한 **뒤에만** 읽기 토큰을 본다(남의 웹사이트가 보낸 요청은 토큰 이유로 세지 않는다) — 틀리거나 없으면 403, 버린 횟수는 `DropReason`의 `ws-token`으로 센다(토큰 값은 세지도 남기지도 않는다).
- 화면이 새로 연결하면 지금 상태(에이전트 목록·마지막 말풍선)를 먼저 보내고, 그 뒤 이벤트를 이어 보낸다.
- 받는 쪽이 느려도 서버가 쌓아 두지 않는다 — 화면별 대기열 상한을 두고, 넘치면 오래된 것부터 버린다.
- 화면으로 나가는 표시 필드(`branch`·`agentId`·`agentType`·`sessionId`·말풍선·`folder`)는 모두 `redactAndTruncate`(가린 뒤 자르기)를 거친다. 다만 `key`(내부 맵 색인)는 **원래 값**으로 계산한다 — 표시용 가리기가 같은 세션·에이전트를 다른 행으로 쪼개면 안 된다.

### 프로젝트 이름(`folder`, 4단계)

`AgentView.folder`는 폴더 하나가 아니라 **프로젝트**(저장소) 이름이다 — worktree·하위 폴더에서 돈 세션도 같은 이름으로 묶여 화면에서 같은 팀 구역에 앉는다(`apps/server/src/project-name.ts`). 계약 타입(`folder: string`)은 그대로이고 값만 바뀌었다. `cwd`에서 처음 맞는 것을 쓴다:

1. 이 저장소가 쓰는 worktree 구조 — 경로 조각에 `<저장소>/.claude/worktrees/<이름>` 꼴(`.claude`는 대소문자 무시)이 끼어 있으면 `<저장소>` 이름.
2. `.git`을 위로 찾은 저장소 이름(`locateGit`, `git-branch.ts`) — worktree(`gitdir: <X>/.git/worktrees/<이름>`, 구분자 `/`·`\` 섞여도 됨)는 `<X>` 이름, 서브모듈(`gitdir: ../.git/modules/x`)처럼 다른 꼴이면 `.git`이 있는 폴더 이름.
3. `cwd`의 마지막 조각(`.git`도 없을 때, 지금까지의 동작).

`locateGit`은 UNC 경로(`\\host\share\...`)·Windows 장치 경로(`\\?\...`)나 `gitdir:`이 그 꼴이면 **fs를 건드리지 않고 `null`**을 돌려준다(SMB 네트워크 접속으로 멈추는 것을 막음 — S7) — 그런 cwd는 ③(마지막 조각)으로 떨어진다. `cwd` 길이가 Windows 최대 경로(**32767**)를 넘어도 같다. 결과는 `redactAndTruncate`를 거쳐 화면으로 나간다(S4). ②는 브랜치 읽기와 **같은 30초 캐시 판**(`createBranchReader`, 상한 **256**개)을 공유해서 쓴다(`server.ts`가 한 번 만들어 넘김) — 화면 행마다 `.git`을 다시 읽지 않는다.

## hook 스크립트

**백그라운드 명령형 hook**(설정에 `async: true`) + 빌드 없이 그대로 도는 순수 JS(`.mjs`), 의존성 없음([ADR 002](../adr/002-stage-0-stack.md)).

- 표준 입력을 읽어(상한 1MiB — 넘으면 보내지 않고 끝), 설치 때 만든 **설치별 비밀 토큰**을 헤더에 붙여 `/events`에 POST한다(보안 S3). **`fetch`가 아니라 `node:http`의 `http.request`**를 쓴다 — `fetch`는 기본으로 3xx를 따라가고(`redirect: "follow"`) 프록시 환경 변수를 타서, 둘 다 요청이 `127.0.0.1` 밖으로 나갈 길이 될 수 있다(S1·S7). `http.request`는 리다이렉트를 따라가지 않고, `agent: false`로 프록시도 타지 않는다. 요청 자체는 `AbortSignal.timeout(700)`으로 끊고, 그와 별개로 **시작 즉시 1.5초 워치독**(`setTimeout(() => process.exit(0), 1500).unref()`)을 걸어 무슨 일이 있어도 1.5초 안에 끝낸다. 오류는 모두 무시, stdout 없음, **항상 종료 코드 0**(보안 S8).
- 받은 입력 내용을 실행하거나 셸에 끼워 넣지 않는다. 표준 입력을 그대로(바이트 그대로) 넘기기만 한다 — 가리는 일은 hook이 아니라 서버가 한다.
- Windows에서 셸 차이를 피하려고 **셸을 거치지 않는 실행 형태**(`node <절대 경로>`)로 등록한다.
- `onFailure: "block"`을 쓰지 않는다(보안 S8) — hook은 관찰만 한다.
- `hooks/`에는 이 스크립트와 **설치·제거 스크립트**를 둔다. 설치 스크립트는 `~/.claude/settings.json`에 바뀔 내용을 먼저 보여 주고 확인을 받으며, Windows 경로는 대소문자 무시로 비교한다(재설치 때 중복 항목이 쌓이는 것을 막음). 설치할 때 hook 스크립트를 저장소 밖(`~/.agent-office/hook.mjs`)으로 복사해 그 복사본을 실행하게 한다 — 저장소 코드를 고치는 중에도 실행 중인 hook이 바뀌지 않는다. 토큰은 서버가 아직 못 찾았을 때만(값을 찾기 전까지만) 요청마다 다시 읽는다 — 서버를 먼저 켜고 나중에 설치해도 재시작 없이 다음 요청부터 인식한다.

## 코드

- TypeScript strict, `any` 금지. 꼭 넓게 받아야 하는 곳(hook 원본 JSON)은 `unknown`으로 받아 계약 스키마로 좁힌다.
- 환경 설정(포트 등)은 설정 모듈(`packages/shared`) 한 곳에서 읽는다.
