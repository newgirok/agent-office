# 0단계(골격) 설계 — ADR 001 "0단계에서 정할 것" 확정

> 상태: **승인됨** (2026-11-11, 사용자: "전부 승인" — 문서와 §8 🔴 목록 전체). 사용자 결정: "추천안으로 진행하되, 대중적·표준적·트렌드인 것을 조사해서" (2026-11-11).
> 표시: **[사용자]** 사용자가 정한 것 · **[내 판단]** 내가 조사를 근거로 정한 것 · 🔴 승인 필수 영역

## 1. 의도

내 PC에서 도는 Claude Code 에이전트들을 픽셀아트 사무실로 보는 관제판([PRD](../../prd.md))의 **뼈대**를 세운다. 0단계는 기능이 아니라, 1~4단계가 흔들리지 않을 기술 선택과 빈 앱이다.

- 사용자는 조사 기반 추천을 원했다. 그래서 선택마다 "얼마나 대중적·표준적인가"를 근거로 적는다.
- 나중에 1인 사업장 일(메일·일정·문서)을 하는 에이전트까지 볼 수 있게, **화면 이벤트를 개발 용어가 아닌 일반 활동 분류**로 둔다 **[사용자]**. 지금 사업용 기능을 만들지는 않는다.

## 2. 목표 · 비목표 · 반목표

**목표**
- ADR 001의 다섯 가지(hook 이벤트·필드, 전달 방식, 화면 기술, 서버 기술, 포트)를 정하고 ADR 001을 Accepted로 바꾼다.
- 화면 이벤트의 활동 분류(§5)를 정한다 — 1단계 계약의 토대.
- 빈 모노레포: `pnpm install` 뒤 `dev`·`typecheck`·`lint`·`test`가 돌고, CI가 통과한다.

**비목표 (0단계에서 안 함)**
- hook 설치, 이벤트 받기, 비밀값 가리기 구현 — 1단계.
- 픽셀아트·에셋 — 2단계.
- 1인 사업장용 행동·그림·개인정보 가리기 — 그런 에이전트를 실제로 돌릴 때 따로.

**반목표 (돌아가도 실패인 것)**
- 화면이 도구 이름(`Read`, `Bash`)을 직접 알아야 하는 구조 — 도구가 늘 때마다 화면을 고치게 된다.
- hook이 Claude Code를 늦추거나, 서버가 꺼졌을 때 에이전트 동작이 바뀌는 것.
- 남의 PC·웹페이지에서 내 에이전트 활동이 보이는 것.

## 3. 조사 요약 — 비슷한 프로젝트 (2026-11-11)

| 프로젝트 | ★ | 받는 법 | 화면 · 렌더러 | 서버 · 전송 |
|---|---|---|---|---|
| Pixel Agents | ~10.1k | hook(+기록 파일 보조) | React 19 · Canvas 2D 직접 | Fastify · WebSocket |
| Clawd on Desk | ~6.7k | hook·로그 | Electron · SVG | 로컬 HTTP |
| disler observability | ~1.6k | hook(Python) | Vue 3 · Vite | Bun · WebSocket |
| claude-office (paulrobello) | ~613 | hook | Next.js 16 · PixiJS 8 | FastAPI · WebSocket |
| Claude-Office (W17ant) | ~352 | hook·statusline | React · Vite · 자체 렌더러 | Express + ws |
| CodeMap Hotel | ~134 | hook | Vue | Node · WebSocket |
| agent-virtual-office | ~69 | hook | React 19 · SVG | SSE |
| Cubicle | ~58 | hook(Node) | 의존성 없음 | Node |

사실상 표준: **hook → 로컬 서버 → 정규화 → WebSocket → React + Canvas/PixiJS**. ADR 001과 같다.

설계에 반영하는 교훈:
1. **이벤트 받는 곳에 설치별 비밀 토큰** — Host·Origin 검사만으로는 같은 PC의 다른 프로그램이 가짜 이벤트를 넣는 것을 못 막는다. 🔴 보안 S3에 추가(§7).
2. **짧은 상태 최소 표시 시간(~300ms)** — 빠른 도구가 깜빡이지 않게. 2단계 화면 규칙.
3. **Windows hook 설정은 대소문자 무시로 비교** — 재설치 때 중복 항목이 쌓인 사례. 1단계 설치 스크립트 규칙.
4. **Anthropic Clawd 캐릭터·팬아트 금지** — 에셋 대장 "넣으면 안 되는 것"에 추가.

## 4. 결정

### 4.1 hook 이벤트와 필드 [내 판단 — 공식 문서 확인]

출처: <https://code.claude.com/docs/en/hooks>. 1단계에서 실제 세션으로 다시 확인한다.

| hook 이벤트 | 쓰는 곳 | 주요 필드 |
|---|---|---|
| 모든 이벤트 공통 | 누구인지 | `session_id`, `cwd`, `hook_event_name`, `agent_id`·`agent_type`(서브에이전트 안에서만 있음) |
| `SessionStart` / `SessionEnd` | 메인 캐릭터 등장·퇴장 | `source` / `reason` |
| `SubagentStart` / `SubagentStop` | 서브에이전트 캐릭터 등장·퇴장 | `agent_id`, `agent_type` |
| `UserPromptSubmit` | 생각 시작 | (`prompt`는 **받지 않는다**) |
| `PreToolUse` | 활동 시작 | `tool_name`, `tool_input`, `tool_use_id` |
| `PostToolUse` / `PostToolUseFailure` | 활동 끝 | `tool_use_id` (`tool_response`는 **받지 않는다** — S4) |
| `PermissionRequest`, `Notification`(`notification_type` = `permission_prompt`·`agent_needs_input`·`elicitation_dialog`·`elicitation_url_dialog`) | 나를 기다림 | `tool_name`, `notification_type` (`message`는 **받지 않는다** — 명령 원문이 섞일 수 있다. 말풍선은 서버가 `tool_name`·종류로 만든다) |
| `Notification`(`idle_prompt`) | 쉼 | `notification_type` |
| `Stop` | 끝남 | — (`last_assistant_message`는 받지 않는다) |
| `StopFailure` | 막힘 | `error_type` |

`Notification`의 다른 종류(`auth_success`, `quota_*` 등)는 받아도 버린다.

- 서브에이전트 구분: **`agent_id`가 있으면 그 서브에이전트, 없으면 메인.** 3단계의 핵심이 공식 필드로 해결된다.
- 나머지 이벤트(`PreCompact`, `CwdChanged` 등)는 받지 않는다(설정에 등록하지 않음).

### 4.2 hook 전달 방식 — **백그라운드 명령형 hook** (`async: true` + `.mjs`) [내 판단]

| | 백그라운드 명령형 (추천) | HTTP hook | 보통 명령형 |
|---|---|---|---|
| Claude Code가 기다리나 | **안 기다림**(`async`) | timeout까지 기다림(기본 600초 → 짧게 설정 필요) | 스크립트가 끝날 때까지 |
| 서버가 꺼졌을 때 | **조용함** | 도구마다 "hook error" 알림이 뜬다 — 화면을 늘 켜 두지 않으면 시끄럽다 | 조용함 |
| 비용 | Node 실행 ~175ms(이 PC 실측), 뒤에서 돎 | 프로세스 없음 | ~175ms가 그대로 지연 |
| 위험 | stdout·종료 코드 실수 → 스크립트를 아주 작게, 테스트로 막음 | 응답 본문 JSON이 결정으로 읽힘 → 서버는 본문 없는 `204` | 같음 |

- "서버가 꺼져도 평소대로"(PRD)를 **알림까지 포함해** 지키는 것은 백그라운드 명령형뿐이라 이것을 고른다. 1단계에서 "async hook의 출력·종료 코드는 결과에 반영되지 않는다"와 "HTTP hook 실패 알림"을 실제 세션으로 확인하고, 다르면 다시 고른다.
- 스크립트는 **빌드 없이 도는 순수 JS(`.mjs`)** — TS 형 제거도 실행 비용(+50ms)이 있다. 의존성 없음, 표준 입력을 읽어 토큰 헤더를 붙여 `fetch`로 POST, 시간 제한 1초, 모든 오류 무시, stdout 없음, 항상 종료 코드 0.
- Windows: 셸 차이를 피하려고 셸을 거치지 않는 실행 형태(`node <절대 경로>`)로 등록한다.
- 서버 `/events`도 **항상 본문 없는 `204`**로 답한다 — 나중에 HTTP hook으로 바꿔도 안전하게(보안 S8 추가 🔴).
- `hooks/`에는 이 스크립트와 **설치·제거 스크립트**(바뀔 내용을 보여 주고 확인받음, 경로는 대소문자 무시로 비교)를 둔다. 설치는 1단계, 🔴.

### 4.3 화면 기술 — **Vite 8 + React 19 SPA, 렌더러는 PixiJS 8(명령형)** [내 판단]

| | 최신 | 주간 | ★ | 판단 |
|---|---|---|---|---|
| **Vite** (+ `@vitejs/plugin-react`) | 8.3 (Rolldown 기본, 안정) / 6.3 | 264M | 84k | **추천.** State of JS 2025 만족도 98% |
| **React** | 19.3 | 252M | 252k | **추천.** 사용률 83%, 사실상 표준 |
| Next.js | 16.4 | 92M | 143k | 서버 렌더링·라우팅이 필요 없다(로컬 SPA) |
| Svelte · Vue · Solid | 5.57 · 3.5 · 1.9 | 9~25M | — | 좋지만 대중성에서 React에 밀림 |

픽셀아트 렌더러:

| | 최신 | 주간 | ★ | 판단 |
|---|---|---|---|---|
| **PixiJS** | 8.22 | 1.83M | 48.7k | **추천.** 2D 웹 렌더러 중 가장 대중적. 엔진이 아니라 렌더러라 React 앱에 넣기 쉽다. 비슷한 프로젝트 claude-office도 씀 |
| Canvas 2D 직접 | — | — | — | 의존성 0, 대표 프로젝트 Pixel Agents가 씀. 스프라이트 수십 개면 충분 — **유력한 대안** |
| `@pixi/react` | 8.0 | 167k | 2.9k | 쓰지 않는다. 장면 하나에 reconciler 층은 과하고, 활동이 느리다(마지막 push 2026-01) |
| Phaser 4 | 4.2 | 841k | 40.7k | 게임 엔진 전체 — 자체 루프·씬이 React와 겹친다 |

- PixiJS를 고른 이유: 사용자가 "대중적·표준적"을 원했고, 3단계(세션 여럿 × 서브에이전트)와 4단계 효과에서 여유가 있다. React의 `useEffect`에서 `Application`을 만드는 **명령형**으로 쓴다. 렌더 루프는 Pixi의 ticker 하나.
- 픽셀 선명하게: 텍스처를 불러오기 **전에** `TextureStyle.defaultOptions.scaleMode = 'nearest'`, `roundPixels: true`, 정수 배율, CSS `image-rendering: pixelated`.
- **말풍선은 DOM 오버레이**(캐릭터 좌표에 맞춘 요소에 `textContent`) — 한글 비트맵 글꼴은 글자가 11,172자라 비현실적이고, 보안 S5를 DOM 규칙 하나로 지킬 수 있다. 비슷한 프로젝트 대부분이 같은 방식.
- 지도: 사무실 하나라 Tiled JSON을 직접 읽어 배치한다(`@pixi/tilemap`은 필요해질 때만).
- 타일: **16×16**(가장 흔함), 정수 3~4배 확대 — 2단계에서 에셋과 함께 확정해 화면 규칙에 적는다.
- 패널 스타일: **CSS Modules**(Vite 내장, 의존성 없음). Tailwind v4가 가장 인기지만 패널 하나에는 과하다 — 패널이 커지면 다시 본다.
- 화면 테스트: Vitest 5 + Testing Library(React 16.3) + jsdom(상태·스토어), Playwright 1.65(스모크·스크린숏). jsdom은 캔버스를 못 그리므로 렌더러는 스크린숏으로 본다.
- **설치 시점:** 0단계는 빈 React 앱만. PixiJS는 2단계, Testing Library·jsdom은 화면 테스트가 생길 때(1단계), Playwright는 2단계.

### 4.4 서버 기술 — **Hono + @hono/node-server 2 + ws** [내 판단]

수치는 npm 주간 내려받기(2026-11-03~09)·GitHub 별.

| | 최신 | 주간 | ★ | 판단 |
|---|---|---|---|---|
| **Hono** + @hono/node-server | 4.13 / 2.1 | 104M | 32.9k | **추천.** State of JS 2025 만족도 상위권, 작다, 웹 표준 `Request`. node-server 2에 WebSocket 업그레이드 내장(`ws`만 더함) |
| Fastify + @fastify/websocket | 5.12 | 22M | 37.4k | 보수적 대안(Pixel Agents가 씀) |
| NestJS | 12.4 | 24M | 77k | 경로 두 개에 너무 무겁다 |
| node:http + ws | — | — | — | 의존성 최소. 미들웨어(Origin·Host·크기 제한)를 직접 짜야 함 |

- Node에는 내장 WebSocket **서버**가 없다(클라이언트만). → `ws` 8.22.
- 계약 검사: **Zod 4**(4.6, 주간 454M — 사실상 표준). `packages/shared`에 두고 서버·화면이 같이 쓴다.
- 서버 실행: **Node 내장 TS 형 제거**(24.12부터 안정, 플래그 없음). 개발 중 다시 띄우기는 `node --watch`. 빌드 도구(tsdown)는 필요해질 때만. tsup은 유지 중단이라 쓰지 않는다.

### 4.5 포트 🔴 [내 판단]

| | 포트 | 이유 |
|---|---|---|
| 서버(이벤트 받기·WebSocket) | **4280** | 흔한 개발 포트(3000·3333·4000·5173·8080 — 비슷한 프로젝트·dumb-dumb가 씀)와 안 겹침 |
| 화면 개발 서버 | **4281** | 서버 옆 번호로 기억하기 쉽게 |

- 둘 다 `127.0.0.1`에만(S1). **호스트는 코드에 고정하고 설정으로 바꿀 수 없다** — 환경 변수 한 줄로 S1이 깨지지 않게 [내 판단]. 포트만 `packages/shared`의 설정 한 곳에서 읽고, 환경 변수로 바꿀 수 있다.
- WebSocket Origin 허용 목록: `http://127.0.0.1:4281`, `http://localhost:4281`. 나중에 서버가 빌드된 화면을 직접 내보내면 서버 자신의 주소를 더한다(1단계 이후 판단).

### 4.6 모노레포 · 언어 · 린트 · 테스트 · CI [내 판단]

| 항목 | 고른 것 | 근거 |
|---|---|---|
| Node | **24 LTS** (`.nvmrc` 24, `engines >=24.12`) | 이 PC에 24.15 설치됨, 2028-04까지 지원. 26이 Active LTS지만 새로 설치해야 함 — CI에서 24·26 둘 다 돌려 막힘 없게 |
| 패키지 관리 | **pnpm 12** (`packageManager` 필드로 고정) | ADR 001 결정 |
| 작업 실행 | **Turborepo 2.11** | ADR 001 결정 |
| TypeScript | **6.0** | 7.0(Go 네이티브)이 나왔지만 typescript-eslint가 아직 6.1 미만만 지원 |
| 린트·서식 | **ESLint 10(flat config) + typescript-eslint 8 + Prettier 3** | 가장 표준(주간 204M·115M·182M). 트렌드는 oxlint·Biome — 표준을 고르고 기록만 |
| 테스트 | **Vitest 5** (루트 `test.projects`) + Playwright(화면 스모크, 2단계부터) | 주간 180M, 사실상 표준 |
| CI | GitHub Actions: `actions/checkout@v7` · `pnpm/action-setup@v6` · `actions/setup-node@v7`(`cache: pnpm`) → `pnpm install --frozen-lockfile` → `pnpm turbo run typecheck lint test` | 각 액션 최신 |

## 5. 화면 이벤트의 분류 [사용자: 분류로 둔다 · 아래 상태 5 + 활동 10을 승인(2026-11-11)]

### 5.1 조사 근거 (2026-11-11)

| 출처 | 무엇을 분류하나 | 값 |
|---|---|---|
| **ACP `ToolKind`** (Zed Agent Client Protocol, schema v1.31) | 도구 호출의 종류 — "아이콘·진행 표시를 고르려고" | `read` `edit` `delete` `move` `search` `execute` `think` `fetch` `switch_mode` `other` |
| ACP 세션 상태(v2) · `ToolCallStatus` | 에이전트 상태 | `running` `idle` `requires_action` / `pending` `in_progress` `completed` `failed` |
| A2A `TaskState` v1.0 | 작업 상태 | `working` `input-required` `auth-required` `completed` `failed` `canceled` … |
| OpenTelemetry GenAI(아직 Development) | 동작 이름 | `invoke_agent` `execute_tool` `plan` `retrieval` … |
| MCP 도구 성질 표시 | 읽기 전용·파괴적·바깥 세상 | `readOnlyHint` `destructiveHint` `openWorldHint` — **hook 이벤트에는 실리지 않는다** |
| 제품 약 25개(Claude Code Agent View·Codex·Cursor·Devin·Jules·ChatGPT agent·Gemini·pixel-agents…) | 화면에 보이는 상태 | "나를 기다림" ~17개, 끝남 ~11, 읽기·찾기 ~11, 일하는 중 ~10, 생각 ~9, 쓰기 ~8, 쉼 ~8, 실행 ~7, 실패 ~7, 맡기기 ~4, **바깥으로 보내기 0** |

결론: 도구 종류는 **ACP `ToolKind`**가 사실상 표준이고, 상태는 표준·제품 모두 **일함·기다림·끝남·쉼·실패**로 모인다. "바깥으로 보내기"는 어느 표준에도 없지만, 메일 발송·결제를 승인 지점으로 두는 제품이 대부분이라 사업 확장용으로 더한다.

### 5.2 두 축으로 나눈다

캐릭터 하나는 언제나 **상태 하나 + 활동 하나**를 갖는다. 상태는 자세(손 들기·기대기)를, 활동은 일하는 동작(서류·타이핑)을 정한다. 등장·퇴장은 둘과 별개인 이벤트다.

**축 A — 상태 `status`** (A2A·ACP·Claude Code Agent View와 같은 다섯)

| 값 | 뜻 | 들어오는 hook | 캐릭터 (PRD) |
|---|---|---|---|
| `working` | 일하는 중 | `UserPromptSubmit`, `PreToolUse`, `SubagentStart` | 활동(축 B)대로 움직인다 |
| `waiting` | **나를 기다림** | `PermissionRequest`, `Notification`(`permission_prompt`·`agent_needs_input`·`elicitation_dialog`·`elicitation_url_dialog`), `PreToolUse`(`AskUserQuestion`) | 손 들기 + 머리 위 표시, 주황색, 풀릴 때까지 유지 |
| `done` | 이번 일을 끝냄 | `Stop`, `SubagentStop` | "끝났어요" 말풍선, 잠시 뒤 `idle` |
| `idle` | 쉼 · 다음 지시 대기 | `Notification`(`idle_prompt`), `done` 뒤 일정 시간 | 의자에 기대기 |
| `failed` | 막힘 | `StopFailure`(API 오류 등) | 엎드리기, 빨간 말풍선 |

- `waiting`은 이유를 함께 준다: `permission`(승인 — `PermissionRequest`·`permission_prompt`) · `question`(답 필요 — 나머지). 말풍선 글만 달라지고 자세는 같다. 로그인 대기를 알려 주는 hook은 없어서 `auth`는 두지 않는다 [내 판단].
- `waiting`은 그 에이전트의 다음 `PreToolUse`·`PostToolUse`·`Stop`이 오면 풀린다.
- 도구 한 번의 실패(`PostToolUseFailure`)는 상태를 바꾸지 않는다 — 에이전트는 보통 다시 시도한다.

**축 B — 활동 `activity`** (`status = working`일 때. 이름은 ACP `ToolKind`를 그대로 쓰고 `send`·`delegate`만 더한다)

| 값 | 표준 | Claude Code 도구 | 사업 예 | 캐릭터 (PRD) |
|---|---|---|---|---|
| `think` | ACP `think`·`switch_mode`, OTel `plan` | 지시 직후·도구 사이(도구 없음), TodoWrite, 계획 모드 | 같음 | 턱 괴기 ⚠️PRD에 추가 |
| `read` | ACP `read` | Read | 내 문서·장부 열람 | 서류 뒤적이기 |
| `search` | ACP `search` | Grep, Glob, LSP | 받은 메일 검색 | 자료실 다녀오기 |
| `fetch` | ACP `fetch` | WebSearch, WebFetch | 바깥 사이트 조회 | 창가 보기 |
| `edit` | ACP `edit`·`move` | Edit, Write, NotebookEdit | 견적서·초안 쓰기 | 타이핑 |
| `delete` | ACP `delete` | (MCP 삭제 도구) | 일정·파일 지우기 | 파쇄기 ⚠️추가 |
| `execute` | ACP `execute`, OTel `execute_tool.command` | Bash, PowerShell | 자동화 돌리기 | 모니터 앞에서 기다리기 |
| `send` | 없음 — **추가** | (MCP 발송·게시 도구) | 메일 발송·게시·결제 | 우편·전화 ⚠️추가 |
| `delegate` | OTel `invoke_agent`, AG-UI `SUBAGENT_*` | Agent, SendMessage | 같음 | 회의실로 안내 |
| `other` | ACP `other` | Skill, ToolSearch, 분류표에 없는 도구 | 같음 | 그냥 일하는 모습 |

### 5.3 분류하는 법 — `packages/shared`의 순수 함수 하나

순서: **① 직접 적은 표 → ② MCP 도구 이름 규칙 → ③ `other`**.

- ① Claude Code 내장 도구는 위 표대로 직접 적는다.
- ② MCP 도구(`mcp__<서버>__<도구>`)는 도구 이름의 동사로 고른다 — `send|post|reply|publish|invite|pay` → `send`, `delete|remove` → `delete`, `create|update|write|edit` → `edit`, `search|find|query` → `search`, `get|list|read` → `read`. hook에는 MCP 성질 표시가 실리지 않아 이름밖에 쓸 수 없다(추측이므로 틀리면 ①에 적어 덮는다).
- Bash 명령 내용으로 `send`(예: `git push`)를 고르지 않는다 — 명령 원문을 해석하는 일은 비밀값·오판 위험이 크다. Bash는 언제나 `execute`.
- 활동 하나가 너무 짧으면 화면이 최소 ~300ms는 보여 준다(2단계 화면 규칙).

1단계 계약에서 이 두 축을 `packages/shared` Zod 스키마로 적고, 이 표 전체를 단위 테스트로 고정한다.

## 6. 0단계에서 만드는 것

```
.nvmrc                      24
package.json                packageManager: pnpm@12.x, engines.node >=24.12, scripts: dev·build·typecheck·lint·test·format (모두 turbo)
pnpm-workspace.yaml         apps/*, packages/*
turbo.json                  dev(persistent, cache 없음) · build · typecheck · lint · test
tsconfig.base.json          strict, noUncheckedIndexedAccess, verbatimModuleSyntax, erasableSyntaxOnly, module nodenext(서버·shared) / bundler(web)
eslint.config.js            ESLint 10 flat + typescript-eslint(타입 인식) + react-hooks, `no-explicit-any` error
.prettierrc                 기본값에 가깝게
vitest.config.ts            test.projects: apps/*, packages/*
.github/workflows/ci.yml    Node 24·26 × typecheck·lint·test (pull_request, main push)
apps/web/                   Vite 8 + React 19 빈 화면("dumb-dumb-agent-office" 제목 하나), 127.0.0.1:4281, strictPort
apps/server/                Hono + @hono/node-server, 127.0.0.1:4280에서 듣기만(경로 없음 — 1단계에서 /events·WebSocket)
packages/shared/            설정 모듈(호스트 127.0.0.1 고정, 포트만 환경 변수로 덮음) + 테스트 하나
```

- `hooks/`는 1단계에서 만든다.
- 각 앱·패키지에 테스트 하나 이상 — "빈 앱으로 test가 돈다"를 보이기 위해(서버: 127.0.0.1에만 바인딩하는지, shared: 기본 포트·환경 변수 덮기).
- `CLAUDE.md` "명령어" 절을 채운다.
- **ADR 002**(이 문서의 기술 선택)를 새로 쓰고, ADR 001 상태를 Accepted로 바꾼다 — ADR 쓰기는 작업 브랜치에서 하는 예외. 나머지 docs(백엔드 규칙의 hook 방식, 보안 S3·S8 추가, 화면 규칙의 렌더러, PRD의 분류·행동)는 머지 뒤 `docs-writer`가 한다.

0단계 새 의존성 🔴: `typescript@6.0` · `turbo@2.11` · `eslint@10` · `typescript-eslint@8` · `eslint-plugin-react-hooks` · `globals` · `prettier@3` · `vitest@5` · `@types/node` · `vite@8` · `@vitejs/plugin-react@6` · `react@19` · `react-dom@19` · `@types/react` · `@types/react-dom` · `hono@4` · `@hono/node-server@2`.
나중 단계(그때 다시 승인): `zod@4`·`ws@8`(1단계), `@testing-library/react`·`jsdom`(1단계), `pixi.js@8`·`@playwright/test`(2단계).

## 7. 남은 판단 (구현자 몫)

- 각 설정 파일의 세부 옵션, 빈 화면의 문구·모양.
- `turbo` 작업 의존 관계(`typecheck`가 `^build`를 기다릴지 등) — shared를 빌드 없이 `.ts` 그대로 가져다 쓰는 방식(작업 공간 `exports`가 `.ts`를 가리킴)을 기본으로 한다.
- 2단계 에셋: LimeZu 팩은 CC0가 아니고 재배포가 금지라 저장소에 넣을 수 없다. Kenney(CC0)·직접 제작·생성형 AI 중 2단계 기획에서 고른다. 한글 픽셀 글꼴(Galmuri 등)은 라이선스를 확인한 뒤 에셋 대장에 먼저 적는다.

## 8. 🔴 승인 필요 목록

| 항목 | 내용 |
|---|---|
| 포트 | 서버 4280, 화면 개발 4281 (§4.5) |
| 새 의존성 | §6의 0단계 목록 |
| 보안 S3 추가 | 이벤트 받는 곳에 설치별 비밀 토큰(헤더). 토큰은 저장소 밖에 둔다 |
| 보안 S8 추가 | hook은 백그라운드(`async: true`)로 등록, `onFailure: block` 금지. 서버 `/events`는 항상 본문 없는 `204` |
| 백엔드 규칙 변경 | "hook 스크립트(Node)" → "백그라운드 `.mjs` hook 스크립트(빌드 없음·의존성 없음) + 설치·제거 스크립트" |
| pnpm 12 설치 | 이 PC는 pnpm 11.0.9 — 구현 시작 때 12로 올린다(전역 설치) |
| main 머지 | 0단계 PR |
