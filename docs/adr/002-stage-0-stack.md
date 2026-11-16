# ADR 002: 0단계 스택 — hook·화면·서버 기술 선택과 이벤트 분류

**상태:** Accepted (2026-11-11 사용자 승인)

## 결정

- **hook 이벤트**: `SessionStart`/`SessionEnd`, `SubagentStart`/`SubagentStop`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`/`PostToolUseFailure`, `PermissionRequest`, `Notification`(`permission_prompt`·`agent_needs_input`·`elicitation_dialog`·`elicitation_url_dialog`·`idle_prompt`), `Stop`, `StopFailure`만 받는다. 서브에이전트 구분은 공식 필드 `agent_id`(있으면 서브에이전트, 없으면 메인)로 한다. 명령 원문이 섞일 수 있는 필드(`prompt`·`tool_response`·`message`·`last_assistant_message`)는 받지 않는다.
- **hook 전달 방식**: 백그라운드 명령형 hook(`async: true`) + 의존성 없는 `.mjs` 스크립트. 표준 입력을 읽어 `fetch`로 POST, 시간 제한 1초, 오류 무시, stdout 없음, 항상 종료 코드 0. 서버 `/events`도 항상 본문 없는 `204`로 답한다. 스크립트는 설치 때 만든 비밀 토큰을 헤더에 붙여 POST하고, 서버는 토큰이 없거나 틀리면 버린다(보안 S3 추가 — 설계 §8, 사용자 승인 2026-11-11).
- **화면**: Vite 8 + React 19 SPA. 렌더러는 PixiJS 8을 `useEffect` 안에서 명령형으로 사용(Pixi 자체 ticker가 렌더 루프). 말풍선은 DOM 오버레이(`textContent`만, 한글 비트맵 글꼴 비현실적 + 보안 S5를 DOM 규칙 하나로 지킴).
- **서버**: Hono + `@hono/node-server` 2 + `ws`(WebSocket 서버는 Node에 내장되어 있지 않음). 계약 검사는 Zod 4, `packages/shared`에 두고 서버·화면이 같이 쓴다. 실행은 Node 내장 TS 형 제거(24.12+, 플래그 없음).
- **포트**: 서버(이벤트·WebSocket) **4280**, 화면 개발 서버 **4281**. 둘 다 `127.0.0.1`에만 — 호스트는 코드에 고정하고 환경 변수로 바꿀 수 없다(S1). 포트만 `packages/shared` 설정 한 곳에서 읽고 환경 변수로 덮을 수 있다. WebSocket Origin 허용 목록: `http://127.0.0.1:4281`, `http://localhost:4281`.
- **모노레포·언어·도구**: pnpm 12(`packageManager` 고정) + Turborepo 2.11(ADR 001 결정 이어받음), TypeScript 6.0(7.0은 typescript-eslint가 아직 6.1 미만만 지원), ESLint 10(flat config) + typescript-eslint 8 + Prettier 3, Vitest 5(패키지별 `test` 작업을 turbo가 모은다 — 루트 `vitest.config.ts`는 두지 않음). CI는 GitHub Actions, Node 24·26 × Ubuntu + Node 24 × Windows.
- **화면 이벤트 분류**(`packages/shared`의 순수 함수): 캐릭터 하나는 언제나 **상태 하나 + 활동 하나**를 갖는다.
  - 상태(5): `working`(일하는 중) · `waiting`(승인·답 기다림, 이유는 `permission`/`question`) · `done`(이번 일 끝냄) · `idle`(쉼) · `failed`(막힘).
  - 활동(10, `status = working`일 때만): `think`·`read`·`search`·`fetch`·`edit`·`delete`·`execute`·`send`·`delegate`·`other`. 이름은 ACP `ToolKind`를 그대로 쓰고 사업 확장을 위해 `send`·`delegate`만 더했다.
  - 분류 순서: ① 내장 도구는 직접 적은 표 → ② MCP 도구(`mcp__<서버>__<도구>`)는 이름의 동사 규칙(`send|post|reply|publish|invite|pay`→`send`, `delete|remove`→`delete`, `create|update|write|edit`→`edit`, `search|find|query`→`search`, `get|list|read`→`read`) → ③ `other`. Bash는 명령 원문을 해석하지 않고 언제나 `execute`.

## 배경

0단계 골격(모노레포·빈 서버·빈 화면·CI)을 구현하기 전에, hook을 어떻게 받고 무엇으로 화면을 그릴지, 그리고 화면에 보일 상태·활동을 어떤 값으로 고정할지 정해야 다음 단계(이벤트 받기·사무실)가 흔들리지 않는다. 자세한 조사는 [설계 문서](../superpowers/specs/2026-11-11-stage-0-skeleton-design.md) §4·§5.

## 근거 (조사)

전달 방식 비교(설계 문서 §4.2, 이 PC 실측 2026-11-11): 백그라운드 명령형은 Claude Code가 기다리지 않고(`async`) 서버가 꺼져도 조용하다 — 알림까지 포함해 "서버가 꺼져도 평소대로"(PRD)를 지키는 유일한 방식이다. 보통 명령형은 Node 실행 비용(~175ms)이 그대로 지연되고, HTTP hook은 timeout까지 기다리고 서버가 꺼졌을 때 도구마다 "hook error" 알림이 뜬다.

기술별 주간 다운로드·GitHub 스타(npm·GitHub, 2026-11-03~09 조사, 설계 문서 §4.3·§4.4):

| 항목 | 고른 것 | 비교 대상·수치 |
|---|---|---|
| 화면 프레임워크 | Vite 8 + React 19 | React 주간 252M·★252k(사실상 표준, 사용률 83%). Next.js(주간 92M)는 서버 렌더링이 로컬 SPA에 불필요 |
| 렌더러 | PixiJS 8 | 주간 1.83M·★48.7k, 2D 렌더러 중 가장 대중적. Canvas 2D 직접도 유력한 대안(의존성 0)이나 "대중적·표준적" 요구로 Pixi를 고름 |
| 서버 프레임워크 | Hono + `@hono/node-server` 2 | 주간 104M·★32.9k, State of JS 2025 만족도 상위권, node-server 2에 WebSocket 업그레이드 내장. Fastify(주간 22M)는 보수적 대안, NestJS(★77k)는 경로 두 개에 과함 |
| 계약 검사 | Zod 4 | 주간 454M, 사실상 표준 |
| 린트·서식 | ESLint 10 + typescript-eslint 8 + Prettier 3 | 주간 204M·115M·182M, 가장 표준(oxlint·Biome이 트렌드이나 표준을 고름) |
| 테스트 | Vitest 5 | 주간 180M, 사실상 표준 |

이벤트 상태·활동 분류(설계 문서 §5.1, 2026-11-11 조사): 도구 종류는 **ACP `ToolKind`**(Zed Agent Client Protocol, schema v1.31 — `read`·`edit`·`delete`·`move`·`search`·`execute`·`think`·`fetch`·`switch_mode`·`other`)가 사실상 표준이고, 상태는 A2A `TaskState` v1.0·ACP 세션 상태·제품 약 25개(Claude Code Agent View·Codex·Cursor·Devin 등) 조사 모두 **일함·기다림·끝남·쉼·실패** 다섯으로 모였다. "바깥으로 보내기"는 어느 표준에도 없지만(제품 25개 조사에서 0건) 메일 발송·결제를 승인 지점으로 두는 제품이 대부분이라 사업 확장용 활동(`send`)으로 더했다.

## 결과

- 설계 문서와 실제 구현이 다른 세 곳은 구현 기준으로 둔다: ① 루트 `vitest.config.ts`는 만들지 않았다(turbo가 `apps/*`·`packages/*`의 `test` 작업을 패키지별로 모은다) ② `eslint-plugin-react-hooks`는 루트 devDependency로 둔다(앱별로 나누지 않음) ③ 패키지별 `tsconfig.json`(`apps/server`·`apps/web`)에 `"types": ["node"]`를 둔다.
- 서버는 `startServer(port)` 함수로 두어 포트를 주입받게 했다 — 아래 "최종 형태" 결정 때문에, 나중에 데스크톱 앱 트레이 프로세스에서 같은 함수를 재사용할 수 있어야 한다.
- 최종 형태는 **트레이 상주 데스크톱 앱(Electron)**이고, 로드맵에 "데스크톱 앱" 단계를 사무실 단계 뒤에 새로 둔다 — 자세한 기술 결정(패키징·자동 시작·업데이트 등)은 그 단계에서 새 ADR로 다룬다(2026-11-11 사용자 결정).
- 화면에 보이려면 hook 설치가 필요하다(ADR 001). 1단계에서 "async hook의 출력·종료 코드는 결과에 반영되지 않는다"를 실제 세션으로 다시 확인했다 — 결과: 그대로 맞음. 실제 세션 지연 5~26ms(목표 500ms 이하), 서버를 꺼도 hook이 170~200ms 안에 종료 코드 0·출력 없이 끝나고 Claude Code는 평소대로 돌았다. 전달 방식을 바꿀 필요는 없었다.
- 이벤트 상태·활동 분류는 1단계 `packages/shared` Zod 스키마와 단위 테스트로 고정한다. MCP 도구 이름 동사 규칙은 추측이므로 틀리면 직접 적은 표로 덮는다.

이후 바뀐 점(2단계 전 작업, 머지 뒤 docs-writer): MCP 동사 규칙을 글자 포함(`edit`·`get` 같은 짧은 동사가 이름 중간 글자와도 맞던 문제)이 아니라 **단어 단위**로 고쳤다 — 이름을 `_`·`-`·대문자 경계로 나눠 단어마다 비교한다([백엔드 규칙](../backend/conventions.md)). 분류 순서·동사 목록은 그대로다.

이후 바뀐 점(2단계, 머지 뒤 docs-writer, 2026-11-13): PixiJS는 2026-11 재조사에도 그대로 골랐다(ADR은 바꾸지 않음) — 실제 설치 버전 `8.22.0`, `@pixi/react`는 쓰지 않는다(결정 그대로). `lib/render/pixi-renderer.ts` 한 파일에서만 import하고, 동적 `import()`로 불러 약 256kB 별도 빌드 청크로 뗐다. 실측: 12fps·`document.hidden`이면 ticker 정지로 전력은 보일 때 17.7ms/s, 가렸을 때 0.8ms/s. 의존성이 들고 온 Agent Skill은 꺼 둔다(`pnpm-workspace.yaml` `skills.dirs: []`).

이후 바뀐 점(5단계, 머지 뒤 docs-writer, 2026-11-16): **렌더러 결정(PixiJS 8)은 [ADR 004](./004-stage-5-three-renderer.md)로 대체됐다** — three.js r187 저폴리 디오라마, `pixi.js`는 지웠다. 말풍선을 DOM 오버레이(`textContent`만)로 두는 결정은 그대로이고, 팀 팻말 글만 3D 판 텍스처(`fillText`)로 그린다. 이 ADR의 hook·서버·이벤트 분류 결정은 그대로다.
