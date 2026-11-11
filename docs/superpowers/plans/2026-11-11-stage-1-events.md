# 1단계(이벤트 받기) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 실제 Claude Code 세션의 hook 이벤트가 서버를 거쳐(검사·가리기) 화면 글 목록에 500ms 안에 뜨고, 서버를 꺼도 Claude Code가 평소대로 돈다.

**Architecture:** 저장소 밖에 복사한 hook 스크립트가 표준 입력을 토큰 헤더와 함께 `POST /events`로 보낸다. 서버는 항상 본문 없는 204로 답하고, 안에서 Zod 검사 → 정규화 → 가리기 → 상태 갱신 → WebSocket 중계를 한다. 화면은 `useSyncExternalStore` 스토어로 글 목록을 그린다. 계약(`packages/shared`)은 받는 이벤트 스키마와 화면 이벤트 타입의 단일 소스.

**Tech Stack:** Node 24.15 · TypeScript 6 · Zod 4 · Hono 4 + @hono/node-server 2 + ws 8 · React 19 + Vite 8 · Vitest 5 + Testing Library + jsdom

**Spec:** [docs/superpowers/specs/2026-11-11-stage-1-events-design.md](../specs/2026-11-11-stage-1-events-design.md) — 승인됨. 실행자는 이 계획과 설계 문서를 함께 읽는다.

**브랜치:** worktree `.claude/worktrees/stage-1-events`, 브랜치 `stage-1/events`. 계약(`packages/shared`)을 바꾸므로 **직렬로만**(CLAUDE.md 병렬 규칙). 머지는 PR 없이 `--ff-only`(CLAUDE.md 작업 흐름 4).

## Global Constraints

- 서버는 `127.0.0.1`에만, hook도 `http://127.0.0.1:<포트>`로만 보낸다(S1). 호스트를 설정으로 바꿀 수 없다.
- `/events`는 **어떤 경우에도 본문 없는 `204`**(경비·검사 실패·크기 초과 포함). CORS 헤더를 내지 않는다(S2·S8).
- hook 스크립트: 의존성 없음, stdout·stderr에 **아무것도 쓰지 않음**, 항상 종료 코드 0, 1.5초 안에 끝남, 표준 입력을 해석·실행하지 않고 그대로 보냄(S8).
- 가리기 전 글은 함수 밖(로그·상태·소켓·오류 메시지)으로 나가지 않는다. `tool_response`·`prompt`·`message`·`last_assistant_message`·`error_details`·파일 내용 키는 스키마에서 버린다(S4).
- 화면은 React 텍스트로만 그린다 — `dangerouslySetInnerHTML`·`innerHTML` 금지(S5).
- 이벤트는 메모리에만(S6). 디스크에는 `~/.agent-office/`의 `token`·`server.json`·`hook.mjs`만.
- 새 의존성은 설계 §7 목록만: `zod@^4.6`(shared·server) · `ws@^8.22`, `@types/ws@^8.18`(server) · `@testing-library/react@^16.3`, `@testing-library/dom@^10.4`, `jsdom@~30.1`(web devDependencies). **그 밖이 필요하면 멈추고 보고**(승인 필수 영역). 설치 스크립트 허용을 요구받아도 멈추고 보고.
- `engines.node`는 `>=24.15.0`(Task 8에서 올림).
- **사용자의 `~/.claude/settings.json`을 실제로 바꾸는 일은 Task 9에서 사용자 확인 뒤에만.** Task 1~8의 테스트는 임시 경로(`AGENT_OFFICE_CLAUDE_SETTINGS`·`AGENT_OFFICE_HOME`)만 쓴다.
- TypeScript strict, `any` 금지, kebab-case 파일 이름, 상대 import에 `.ts`/`.tsx` 확장자.
- 커밋: `type(scope): 한국어 요약 — 세부`, scope는 `web`·`server`·`shared`·`hooks`·`docs`, `Co-Authored-By` 없음, push 금지. **서브에이전트 지시문·보고는 한국어로.**
- Windows에서 서버·개발 서버를 띄워 확인했다면 자기가 띄운 `node.exe`만 끄고 4280·4281이 비었는지 보인다.

## Review Focus

1. **망가진 입력**(JSON 아님, 2MB, 모르는 이벤트, 필드 타입 틀림) → hook은 1.5초 안에 종료 0·stdout 없음, 서버는 204·상태 그대로. → Task 5·6 테스트.
2. **서버를 세션 도중에 켬 / Pre·Post 순서 뒤바뀜** → 행이 그때 생기고, 이미 끝난 도구의 늦은 Pre는 무시. → Task 4 테스트.
3. **이미 다른 hook이 있는 settings.json**(이 PC에는 `korean-guard.mjs`가 `UserPromptSubmit`·`SessionStart`·`Stop`에 있다) → 설치·재설치·제거 뒤에도 남의 항목이 글자 그대로 남는다. → Task 7 테스트.
4. **화면을 `localhost:4281`로 엶** → 두 Origin 모두 허용. → Task 5 테스트.
5. **잘리는 경계에 걸친 비밀값·폴더 이름 속 비밀값** → 가린 뒤 자르므로 조각이 새지 않는다. → Task 3 테스트.

---

### Task 1: 계약 — 받는 이벤트 스키마·화면 이벤트 타입 (`packages/shared`)

**Files:**
- Create: `packages/shared/src/hook-input.ts`, `packages/shared/src/screen.ts`
- Test: `packages/shared/src/hook-input.test.ts`
- Modify: `packages/shared/src/index.ts`, `packages/shared/package.json`(의존성 `zod`, `exports`에 `"./config": "./src/config.ts"`, `"./screen": "./src/screen.ts"` 추가)

**Interfaces:**
- Produces (`screen.ts`, 런타임 의존 없음 — 화면이 `@agent-office/shared/screen`에서 가져다 씀):
  - `export const STATUSES = ["working","waiting","done","idle","failed"] as const; export type Status = (typeof STATUSES)[number]`
  - `export const ACTIVITIES = ["think","read","search","fetch","edit","delete","execute","send","delegate","other"] as const; export type Activity = …`
  - `export type WaitingReason = "permission" | "question"`
  - `export interface AgentView { key; sessionId; agentId: string | null; agentType: string | null; folder: string; branch: string | null; status: Status; waitingReason: WaitingReason | null; activity: Activity | null; bubble: string; updatedAt: number; latencyMs: number | null }`(필드 의미는 설계 §4.3)
  - `export type ScreenMessage = { type: "snapshot"; agents: AgentView[] } | { type: "upsert"; agent: AgentView } | { type: "remove"; key: string }`
- Produces (`hook-input.ts`):
  - `export const TOOL_INPUT_KEYS = ["file_path","notebook_path","path","pattern","command","url","query","description","subagent_type"] as const`
  - `export type ToolInputDigest = Partial<Record<(typeof TOOL_INPUT_KEYS)[number], string>>`
  - `export const hookInputSchema` — `z.discriminatedUnion("hook_event_name", [...12종])`, 필드는 설계 §4.3 표 그대로(공통 `session_id: string`, `cwd: string`, `agent_id?: string`, `agent_type?: string`). `tool_input`은 문자열인 허용 키만 남긴 `ToolInputDigest`로 변환한다(그 밖의 키·문자열 아닌 값은 버림).
  - `export type HookInput = z.output<typeof hookInputSchema>`
  - `export function parseHookInput(raw: unknown): HookInput | null` — 실패하면 `null`(오류 내용을 밖으로 내지 않음).

- [ ] **Step 1: 실패하는 테스트** — `hook-input.test.ts`에 최소 아래 케이스(값은 그대로):
```ts
it("keeps only allowed tool_input keys", () => {
  const r = parseHookInput({ hook_event_name: "PreToolUse", session_id: "s1", cwd: "C:/w/app", tool_name: "Edit", tool_use_id: "t1",
    tool_input: { file_path: "src/a.ts", old_string: "SECRET", new_string: "x", content: "y" } });
  expect(r).toEqual({ hook_event_name: "PreToolUse", session_id: "s1", cwd: "C:/w/app", tool_name: "Edit", tool_use_id: "t1", tool_input: { file_path: "src/a.ts" } });
});
it("drops tool_response, prompt, message, last_assistant_message", () => {
  expect(parseHookInput({ hook_event_name: "PostToolUse", session_id: "s1", cwd: "c", tool_name: "Bash", tool_use_id: "t1", tool_response: { stdout: "token=abc" } }))
    .not.toHaveProperty("tool_response");
  expect(parseHookInput({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: "c", prompt: "my password is x" })).not.toHaveProperty("prompt");
  expect(parseHookInput({ hook_event_name: "Notification", session_id: "s1", cwd: "c", notification_type: "permission_prompt", message: "rm -rf" })).not.toHaveProperty("message");
  expect(parseHookInput({ hook_event_name: "Stop", session_id: "s1", cwd: "c", last_assistant_message: "x" })).not.toHaveProperty("last_assistant_message");
});
it("keeps agent_id and agent_type for subagents", () => { /* SubagentStart → agent_id·agent_type 남음 */ });
it.each([null, "x", [], {}, { hook_event_name: "CwdChanged", session_id: "s", cwd: "c" }, { hook_event_name: "PreToolUse", session_id: 1, cwd: "c" }])(
  "returns null for invalid or unknown input %#", (raw) => { expect(parseHookInput(raw)).toBeNull(); });
```
그리고 12종 이벤트 각각 "최소 유효 입력 → null 아님" 한 줄씩.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/shared test` → FAIL.
- [ ] **Step 3: 구현** — `pnpm --filter @agent-office/shared add zod@^4.6`. 위 Interfaces 그대로. `index.ts`는 `config.ts`·`hook-input.ts`·`screen.ts`를 다시 내보낸다.
- [ ] **Step 4: 통과 확인** — `pnpm test`·`pnpm typecheck`·`pnpm lint`·`pnpm format:check` 통과.
- [ ] **Step 5: 커밋** — `feat(shared): hook 입력 스키마·화면 이벤트 타입 — 12종 이벤트, 허용 키만 남기기`

---

### Task 2: 계약 — 도구 분류·말풍선 재료 (`packages/shared`)

**Files:**
- Create: `packages/shared/src/classify.ts`, `packages/shared/src/summarize.ts`
- Test: `packages/shared/src/classify.test.ts`, `packages/shared/src/summarize.test.ts`
- Modify: `packages/shared/src/index.ts`

**Interfaces:**
- Consumes: `Activity`, `ToolInputDigest` (Task 1)
- Produces:
  - `export function classifyTool(toolName: string): Activity`
  - `export function summarizeTool(toolName: string, input: ToolInputDigest): string` — **가리기 전** 재료. 자르지 않는다(서버가 가린 뒤 자름).

**분류표(직접 적은 표)**: `Read`→read · `Grep`·`Glob`·`LSP`→search · `WebSearch`·`WebFetch`→fetch · `Edit`·`Write`·`NotebookEdit`→edit · `Bash`·`PowerShell`→execute · `Agent`·`Task`·`SendMessage`→delegate · `TodoWrite`·`EnterPlanMode`·`ExitPlanMode`→think. MCP(`mcp__<서버>__<도구>`)는 도구 이름 동사(백엔드 규칙 그대로: `send|post|reply|publish|invite|pay`→send, `delete|remove`→delete, `create|update|write|edit`→edit, `search|find|query`→search, `get|list|read`→read), 아니면 `other`. 그 밖 `other`.

**말풍선 재료**: 설계 §4.3 예 그대로. 파일 경로는 마지막 이름만(`src/auth.ts`→`auth.ts`). `.env`로 시작하는 파일도 이름만(내용 키는 이미 없음). `Bash`는 `command`의 첫 줄. `WebFetch`는 URL의 호스트만. `Agent`는 `subagent_type ?? description`. MCP는 `<서버> · <도구>`. 재료가 없으면 도구 이름.

- [ ] **Step 1: 실패하는 테스트**
```ts
it.each([["Read","read"],["Grep","search"],["WebFetch","fetch"],["Edit","edit"],["Bash","execute"],["Agent","delegate"],["TodoWrite","think"],
  ["mcp__gmail__send_email","send"],["mcp__calendar__delete_event","delete"],["mcp__notion__create_page","edit"],["mcp__drive__search_files","search"],
  ["mcp__slack__list_channels","read"],["mcp__x__frobnicate","other"],["Skill","other"]])("classifies %s as %s", (t, a) => expect(classifyTool(t)).toBe(a));
it("summarizes", () => {
  expect(summarizeTool("Read", { file_path: "C:/w/app/src/auth.ts" })).toBe("auth.ts 읽는 중");
  expect(summarizeTool("Grep", { pattern: "useSession" })).toBe('"useSession" 찾는 중');
  expect(summarizeTool("Bash", { command: "pnpm test\necho done" })).toBe("pnpm test 실행 중");
  expect(summarizeTool("WebFetch", { url: "https://docs.example.com/a?b=c" })).toBe("웹 읽기: docs.example.com");
  expect(summarizeTool("Agent", { subagent_type: "reviewer" })).toBe("reviewer에게 맡김");
  expect(summarizeTool("Read", { file_path: "C:/w/.env.local" })).toBe(".env.local 읽는 중");
  expect(summarizeTool("mcp__gmail__send_email", {})).toBe("gmail · send_email");
});
```
- [ ] **Step 2: 실패 확인** → **Step 3: 구현** → **Step 4: 통과 확인**(전체 검사) 
- [ ] **Step 5: 커밋** — `feat(shared): 도구 분류·말풍선 재료 — 상태·활동 표, MCP 동사 규칙`

---

### Task 3: 비밀값 가리기 (`apps/server/src/redact.ts`)

**Files:** Create `apps/server/src/redact.ts` · Test `apps/server/src/redact.test.ts`

**Interfaces:**
- Produces:
  - `export const BUBBLE_MAX = 80`
  - `export function redact(text: string): string` — 설계 §4.5 순서대로 규칙 적용, 바꾼 자리는 `[가림:<규칙 이름>]`.
  - `export function redactAndTruncate(text: string, max: number = BUBBLE_MAX): string` — 가린 **뒤** 자른다(넘치면 `max-1`자 + `…`).
- 규칙 이름: `private-key`·`url-credentials`·`github-token`·`anthropic-key`·`openai-key`·`aws-access-key`·`slack-token`·`google-api-key`·`stripe-key`·`jwt`·`bearer`·`secret-assignment`. 정규식은 gitleaks v8.30.1(MIT)에서 옮기고 규칙마다 출처 주석. RE2의 `(?-i:…)`는 풀어 쓰고, 뒤 경계는 lookahead로.

- [ ] **Step 1: 실패하는 테스트** — 규칙마다 **가려야 하는 예 1개 이상 + 남아야 하는 예 1개 이상**(표 기반 `it.each`). 최소:
```ts
["git push https://user:ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@github.com/x", 결과에 "ghp_" 없음, "github.com" 남음]
["curl -H 'Authorization: Bearer abc.def.ghi'", "abc.def.ghi" 없음]
["export OPENAI_API_KEY=sk-proj-…(실제 형식)", "sk-proj-" 뒤 값 없음]
["AKIAIOSFODNN7EXAMPLE", "[가림:aws-access-key]"]
["password=hunter2 ./run", "hunter2" 없음]
["-----BEGIN RSA PRIVATE KEY-----\nMIIE...(잘림)", "MIIE" 없음]
남아야 하는 예: "git push origin main", "sk-learn 설치", "token 개수 세기", "AKIA가 뭐야"
it("redacts before truncating", () => { const s = "x".repeat(70) + " ghp_" + "a".repeat(36); expect(redactAndTruncate(s)).not.toMatch(/ghp_|aaaa/); expect(redactAndTruncate(s).length).toBeLessThanOrEqual(80); });
```
- [ ] **Step 2~4** 실패 확인 → 구현 → 통과(전체 검사)
- [ ] **Step 5: 커밋** — `feat(server): 비밀값 가리기 — gitleaks 규칙, 가린 뒤 자르기`

---

### Task 4: 상태 (`apps/server/src/state.ts`, `git-branch.ts`)

**Files:** Create `apps/server/src/state.ts`, `apps/server/src/git-branch.ts` · Test `state.test.ts`, `git-branch.test.ts`

**Interfaces:**
- Consumes: `HookInput`, `AgentView`, `ScreenMessage`, `classifyTool`, `summarizeTool` (Task 1·2), `redactAndTruncate` (Task 3)
- Produces:
  - `export function readGitBranch(cwd: string): string | null` — `cwd`에서 위로 `.git`을 찾고(폴더면 `HEAD`, 파일이면 `gitdir:`을 따라가 `HEAD`), `ref: refs/heads/<이름>`이면 이름, 아니면 sha 앞 7자. 자식 프로세스 금지, 파일 읽기 4KiB 상한, 실패하면 `null`.
  - `export function createBranchReader(read = readGitBranch, now = Date.now): (cwd: string) => string | null` — 경로별 30초 캐시.
  - `export interface EventMeta { receivedAt: number; sentAt: number | null }`
  - `export interface OfficeState { apply(input: HookInput, meta: EventMeta): ScreenMessage[]; snapshot(): AgentView[]; sweep(now: number): ScreenMessage[] }`
  - `export function createOfficeState(deps: { branchOf(cwd: string): string | null }): OfficeState`
  - 상수: `QUIET_SESSION_MS = 30 * 60_000`, `FINISHED_TOOL_MEMORY_MS = 60_000`.
- 규칙은 설계 §4.4 "상태 규칙" 표 그대로. 말풍선: think `생각 중` · 기다림(permission) `승인 기다림: <도구>`(PermissionRequest의 `tool_name`, 없으면 마지막 Pre의 도구) · 기다림(question) `답을 기다림` · done `끝났어요` · failed `막힘: <error 종류>` · idle `쉬는 중` · working은 `summarizeTool` 결과. **모든 말풍선과 `folder`는 `redactAndTruncate`를 거친다.** `latencyMs = sentAt === null ? null : receivedAt - sentAt`.
- `key`: 메인 `sessionId`, 서브에이전트 `${sessionId}:${agentId}`. `agentType`은 메인 `null`.

- [ ] **Step 1: 실패하는 테스트** — 상태 규칙 표의 **행마다** 한 케이스(입력 → 반환된 `upsert`의 `status`·`activity`·`waitingReason`·`bubble`). 그리고:
  - `SessionStart` 없이 `PreToolUse`가 와도 행이 생긴다.
  - 같은 `tool_use_id`의 `PostToolUse`가 먼저 오고 `PreToolUse`가 나중에 오면 늦은 Pre는 상태를 바꾸지 않는다(`[]` 반환).
  - `SubagentStart`→ 서브에이전트 행(`key = "s1:a1"`), `SubagentStop`→ `{ type: "remove", key: "s1:a1" }`.
  - `SessionEnd` → 그 세션의 모든 행 `remove`.
  - `sweep(now)`: 마지막 이벤트로부터 30분이 지난 세션만 `remove`.
  - 폴더 이름 `C:/w/ghp_` + 36자 → `folder`에 `ghp_` 없음.
  - `git-branch.test.ts`: 임시 폴더에 `.git/HEAD`(`ref: refs/heads/feat/x`) → `"feat/x"`, worktree(`.git` 파일 → `gitdir:`) → 그 HEAD, `.git` 없음 → `null`.
- [ ] **Step 2~4** 실패 확인 → 구현 → 통과(전체 검사)
- [ ] **Step 5: 커밋** — `feat(server): 메모리 상태 — 상태 규칙·순서 뒤바뀜·정리, git 브랜치 읽기`

---

### Task 5: 서버 경로·WebSocket·토큰 (`apps/server`)

**Files:**
- Create: `apps/server/src/token.ts`, `guards.ts`, `app.ts`, `ws-hub.ts` · Test `token.test.ts`, `app.test.ts`, `ws.test.ts`
- Modify: `apps/server/src/server.ts`, `apps/server/src/main.ts`, `apps/server/src/server.test.ts`, `apps/server/package.json`(`zod`·`ws`·`@types/ws`)

**Interfaces:**
- Consumes: `parseHookInput`, `ScreenMessage`, `readPorts`, `HOST`, `DEFAULT_PORTS` (Task 1), `createOfficeState`, `createBranchReader` (Task 4)
- Produces:
  - `token.ts`: `export function agentOfficeHome(env: Readonly<Record<string, string | undefined>>, homeDir: string): string`(=`env.AGENT_OFFICE_HOME || <homeDir>/.agent-office`) · `export function readToken(home: string): string | null` · `export function tokenMatches(expected: string, authorization: string | undefined): boolean`(`Bearer <값>`, 양쪽 sha256 후 `timingSafeEqual`)
  - `guards.ts`: `export function isAllowedHost(host: string | undefined, port: number): boolean` · `export function isAllowedOrigin(origin: string | undefined, webPort: number): boolean`
  - `app.ts`: `export function createApp(deps: { state: OfficeState; token: string | null; serverPort: number; webPort: number; hub: Hub; now(): number }): Hono` — `POST /events`, `GET /ws`(Origin·Host 통과 시 `upgradeWebSocket`, 아니면 `c.body(null, 403)`), 그 밖 404.
  - `ws-hub.ts`: `export interface Hub { add(ws: WebSocket): void; broadcast(msgs: ScreenMessage[]): void; closeAll(): void }` · `export function createHub(opts?: { maxBufferedBytes?: number; heartbeatMs?: number }): Hub`(기본 1MiB·30초, 넘치면 `close(1013)`, pong 없으면 `terminate()`)
  - `server.ts`: `export interface StartOptions { token?: string | null; webPort?: number }` · `export function startServer(port: number, options?: StartOptions): Promise<RunningServer>` — 기본 `token: null`(모든 이벤트 버림), `webPort: DEFAULT_PORTS.web`. `RunningServer`는 그대로.
- `/events` 경비 순서: Origin 있음 → Host → `content-type` → 토큰 → body-limit 64KiB(`onError`도 204) → `parseHookInput`(실패면 버림) → `state.apply` → `hub.broadcast`. 버린 이유는 메모리 카운터(`dropped: Record<string, number>`)로만.
- `/ws` 연결 직후 `{ type: "snapshot", agents: state.snapshot() }`. 화면 메시지는 무시, `maxPayload: 1024`.
- 1분마다 `state.sweep(now())` → broadcast.
- 0단계에서 미룬 것: 시작 뒤 `error`는 `console.error`로 한 줄(가리기 전 글이 들어갈 수 없는 시스템 오류만), `close()`는 `hub.closeAll()` → `server.closeAllConnections()` → `server.close`.
- `main.ts`: `readToken(agentOfficeHome(process.env, os.homedir()))`, 없으면 `console.warn("토큰이 없습니다 — pnpm hooks:install을 먼저 실행하세요. 그전까지 이벤트를 버립니다.")`.

- [ ] **Step 1: 실패하는 테스트**
  - `app.test.ts`(`app.request`, Host는 헤더로 명시): 아래 **모두 204이고 broadcast가 호출되지 않음** — Origin 있음 · Host `evil.com:4280` · `content-type: text/plain` · 토큰 없음/틀림 · 본문 65KiB · JSON 아님 · 스키마 틀림. 정상 요청 → 204, broadcast 1회, 응답 본문 길이 0. `GET /ws`에 Origin `http://evil.com` → 403. `/other` → 404. 어떤 응답에도 `access-control-allow-origin` 없음.
  - `token.test.ts`: 맞음·틀림·길이 다름·`Bearer` 없음·`undefined`.
  - `ws.test.ts`(`startServer(0, { token: "t", webPort: 4281 })` + `ws` 클라이언트): Origin `http://127.0.0.1:4281`·`http://localhost:4281` → 연결되고 첫 메시지 `snapshot` · Origin `http://evil.com` → `unexpected-response` 403 · POST 정상 이벤트 → 연결된 클라이언트에 `upsert` 도착(500ms 안).
  - `server.test.ts`: 기존 4개 유지(`startServer(0)` 그대로 동작) + 연결이 열린 상태에서 `close()`가 끝난다.
- [ ] **Step 2~4** 실패 확인 → 구현 → 통과(전체 검사). 서버를 띄워 확인했다면 끄고 포트 비었음 확인.
- [ ] **Step 5: 커밋** — `feat(server): 이벤트 받기·WebSocket 중계 — 경비·토큰·항상 204, Origin·Host 검사, 연결 정리`

---

### Task 6: hook 스크립트 (`hooks/` 패키지)

**Files:**
- Create: `hooks/package.json`(`@agent-office/hooks`, scripts `lint`·`test`·`typecheck`), `hooks/tsconfig.json`(테스트용, `types: ["node"]`), `hooks/agent-office-hook.mjs`, `hooks/agent-office-hook.test.ts`
- Modify: `pnpm-workspace.yaml`(`hooks` 추가), `eslint.config.js`(`.mjs`가 실제로 린트되는지 확인 — 0단계에서 미룬 것)

**Interfaces:**
- Produces: `hooks/agent-office-hook.mjs` — 설계 §4.1의 5단계 그대로. 홈 폴더는 `process.env.AGENT_OFFICE_HOME || <os.homedir()>/.agent-office`. 읽는 파일: `token`(앞뒤 공백 제거), `server.json`(`{ "port": number }`). 헤더: `content-type: application/json`, `authorization: Bearer <토큰>`, `x-agent-office-sent-at: <Date.now()>`. 표준 입력 상한 1MiB(넘으면 보내지 않음).

- [ ] **Step 1: 실패하는 테스트** — `spawn(process.execPath, [hookPath], { env: { ...process.env, AGENT_OFFICE_HOME: <임시 폴더> } })`, stdin에 JSON을 쓰고 `end()`. 각 경우 `code === 0`, `stdout === ""`, `stderr === ""`:
  - 닫힌 포트(`listen(0)` 후 close한 포트를 `server.json`에) → 1500ms 안
  - 연결만 받고 응답 안 하는 `net.Server` → 1500ms 안
  - 정상 `http.Server` → 받은 요청: 메서드 POST, 경로 `/events`, `authorization: Bearer <토큰>`, `x-agent-office-sent-at`이 숫자, 본문이 보낸 표준 입력과 **바이트 그대로 같음**(셸 특수문자 `` `$(whoami)`; & | > `` 포함한 문자열로)
  - 토큰 파일 없음 → 요청 없이 종료
  - 2MiB 표준 입력 → 요청 없이 종료
- [ ] **Step 2~4** 실패 확인 → 구현 → 통과(전체 검사, `hooks` 패키지 포함)
- [ ] **Step 5: 커밋** — `feat(hooks): 이벤트 보내는 hook 스크립트 — 의존성 없음, stdout 없음, 1.5초 안 종료`

---

### Task 7: 설치·제거기 (`hooks/install.mjs`, `hooks/uninstall.mjs`)

**Files:** Create `hooks/install.mjs`, `hooks/uninstall.mjs`, `hooks/install.test.ts` · Modify 루트 `package.json`(scripts `"hooks:install": "node hooks/install.mjs"`, `"hooks:uninstall": "node hooks/uninstall.mjs"`)

**Interfaces:**
- 환경 변수: `AGENT_OFFICE_CLAUDE_SETTINGS`(기본 `<홈>/.claude/settings.json`), `AGENT_OFFICE_HOME`, `AGENT_OFFICE_SERVER_PORT`(server.json에 쓸 포트, 없으면 4280). 인자: `--yes`(확인 건너뜀), 제거기 `--purge`.
- 등록 이벤트 12종, 핸들러 `{ "type": "command", "command": process.execPath, "args": ["<AGENT_OFFICE_HOME>/hook.mjs"], "async": true }`(경로는 `/`로 정규화), matcher 없음.
- 우리 항목 판별: 핸들러 `args[0]`을 정규화(소문자, `\`→`/`)해 `<홈>/hook.mjs`와 같으면 우리 것.
- 절차는 설계 §4.2 그대로(파싱 실패면 중단·종료 코드 1, 바뀌는 이벤트 목록과 핸들러를 보여 주고 `y` 대기, 백업 `settings.json.agent-office-backup`은 없을 때만, 임시 파일 → rename → 다시 읽어 확인, `disableAllHooks`면 경고). 설치기는 토큰(`flag: "wx"`), `server.json`, `hook.mjs` 복사, 마지막에 "Node 위치가 바뀌면 다시 실행하세요" 안내.

- [ ] **Step 1: 실패하는 테스트**(CLI를 자식 프로세스로, `--yes`, 임시 경로):
  - settings 없음 → 생성, 12개 이벤트에 핸들러 1개씩, `command`가 `process.execPath`.
  - **기존 hook 보존**: 아래 픽스처(이 PC의 실제 구조)로 설치 → 기존 `korean-guard` 항목이 **깊은 비교로 그대로**, 우리 핸들러는 묶음으로 추가.
```json
{ "language": "korean", "hooks": {
  "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node", "args": ["C:/Users/u/.claude/hooks/korean-guard.mjs", "--remind"], "timeout": 5 }] }],
  "Stop": [{ "hooks": [{ "type": "command", "command": "node", "args": ["C:/Users/u/.claude/hooks/korean-guard.mjs"], "timeout": 10 }] }] } }
```
  - 두 번 설치 → 우리 핸들러 중복 없음. 홈 경로 대소문자·`\`만 다르게 한 설치 → 중복 없음.
  - 파싱 실패 settings → 종료 코드 1, 파일 바이트 그대로.
  - 토큰이 이미 있으면 그대로(내용 동일), 없으면 43자 base64url.
  - 제거 → 위 픽스처와 깊은 비교로 같아짐(빈 묶음·빈 이벤트 키 정리). `--purge` → 홈 폴더 없음.
  - `--yes` 없이 stdin에 `n` → 파일 안 바뀜.
- [ ] **Step 2~4** 실패 확인 → 구현 → 통과(전체 검사)
- [ ] **Step 5: 커밋** — `feat(hooks): hook 설치·제거기 — 확인·백업·원자적 쓰기, 남의 hook 보존, 중복 없음`

---

### Task 8: 화면 글 목록 (`apps/web`)

**Files:**
- Create: `apps/web/src/lib/office/office-store.ts`, `office-store.test.ts`, `apps/web/src/features/event-list/event-list.tsx`, `event-list.test.tsx`, `apps/web/tsconfig.node.json`
- Modify: `apps/web/src/app.tsx`, `app.test.tsx`, `apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/package.json`, 루트 `package.json`(`engines.node` `>=24.15.0`), `eslint.config.js`(web `src/`에 Node 전역 없음)

**Interfaces:**
- Consumes: `AgentView`, `ScreenMessage` (`@agent-office/shared/screen`, `import type`), `DEFAULT_PORTS`·`HOST` (`@agent-office/shared/config`)
- Produces:
  - `export interface OfficeSnapshot { connection: "connecting" | "open" | "reconnecting"; agents: readonly AgentView[] }`
  - `export interface OfficeStore { subscribe(listener: () => void): () => void; getSnapshot(): OfficeSnapshot }`
  - `export function createOfficeStore(opts: { url: string; WebSocketImpl?: typeof WebSocket; random?: () => number; schedule?: (fn: () => void, ms: number) => () => void }): OfficeStore`
  - `export function EventList(props: { store: OfficeStore }): React.JSX.Element`
- 스토어 규칙은 설계 §4.6 그대로(첫 구독 때 연결, 마지막 구독 해제 뒤 짧게 지연해 닫음, `close`에서만 재연결 `random(0, min(30000, 500·2^n))`, 첫 메시지에서 횟수 0, `snapshot`은 **교체**, `upsert`·`remove` 반영, 스냅샷 객체는 바뀔 때만 새로).
- 서버 주소: `vite.config.ts`의 `define: { __AGENT_OFFICE_SERVER_PORT__: JSON.stringify(readPorts(process.env).server) }` → `ws://127.0.0.1:${__AGENT_OFFICE_SERVER_PORT__}/ws`(전역 선언은 `src/env.d.ts`).
- 목록: 세션(`folder` · `branch`)별 묶음, 행 = 에이전트(메인 / `agentType`) · 상태 · 활동 · 말풍선 · 시각 · 지연 ms. 연결 상태 한 줄. 텍스트로만.
- tsconfig: `tsconfig.json`은 `src`만(`types: []`), `tsconfig.node.json`은 `vite.config*.ts`(`types: ["node"]`). `typecheck` 스크립트는 둘 다 검사.
- 의존성: `pnpm --filter @agent-office/web add -D @testing-library/react@^16.3 @testing-library/dom@^10.4 jsdom@~30.1`, 화면 테스트는 `// @vitest-environment jsdom`.

- [ ] **Step 1: 실패하는 테스트**
  - `office-store.test.ts`(가짜 WebSocket 클래스 주입): 구독 → 연결 1번 · `snapshot` 수신 → `agents` 교체·`connection: "open"` · `upsert` 새 key 추가·같은 key 교체 · `remove` · 같은 상태에서 `getSnapshot()`이 같은 객체 · `close` → `reconnecting`, `schedule`에 `random()*min(30000, 500·2^n)` 지연 등록 · 다시 연결 후 스냅샷으로 교체 · 마지막 구독 해제 → 연결 닫힘.
  - `event-list.test.tsx`: 두 세션 → 묶음 두 개 · 말풍선 `<img src=x onerror=alert(1)>` → 화면에 그 글자 그대로, `container.querySelector("img")`는 `null` · 지연 `123` → `123ms` 표시.
  - `app.test.tsx` 갱신(제목 + 목록이 그려짐).
- [ ] **Step 2~4** 실패 확인 → 구현 → 통과(전체 검사 + `pnpm build`). `eslint --print-config apps/web/src/app.tsx`의 globals에 `process`가 없음을 보인다.
- [ ] **Step 5: 커밋** — `feat(web): 이벤트 글 목록 — WebSocket 스토어·재연결, 세션별 묶음, 지연 표시`

---

### Task 9: 실제 세션 확인 (컨트롤러가 사용자와 함께)

이 작업은 서브에이전트가 아니라 컨트롤러가 한다(사용자 설정을 바꾸므로).

- [ ] **Step 1:** 전체 검사 `pnpm format:check && pnpm turbo run typecheck lint test build --force` 통과.
- [ ] **Step 2: 🔴 hook 설치** — worktree에서 `pnpm hooks:install`을 실행해 **바뀔 내용을 사용자에게 보여 주고, 사용자가 `y`라고 하면** 설치. 설치 뒤 `/hooks`에서 12개 이벤트에 `hook.mjs`가 보이는지 사용자에게 확인 요청.
- [ ] **Step 3:** `pnpm dev`(백그라운드) → playwright-cli로 `http://127.0.0.1:4281` 열기 → 이 세션에서 도구 몇 개 사용 → 목록에 행이 뜨고 **지연 칸이 500ms 이하**인지, 상태가 바뀌는지 확인 → 스크린숏.
- [ ] **Step 4:** 이벤트 12종 중 실제로 온 것과 필드 이름이 설계와 같은지 확인(서버 메모리 카운터 또는 목록). 다르면 기록하고 사용자에게 보고.
- [ ] **Step 5:** 서버를 끄고 도구를 몇 개 더 써서 Claude Code가 평소대로 도는지 확인(눈에 띄는 지연·오류 없음).
- [ ] **Step 6:** 서버·개발 서버 프로세스 정리, 포트 비었음 확인.

### 마무리

- 최종 브랜치 리뷰(가장 성능 좋은 모델) → `reviewer`·`security`(S1~S5·S8) → ★승인 ②(리뷰 리포트 + 스크린숏 + 실제 세션 결과) → main `--ff-only` → push(pre-push 검사) → worktree·브랜치 삭제 → `docs-writer`(백엔드 규칙의 처리 순서 문구, 테스트 전략 1단계 완료, 로드맵, ADR 002의 "1단계에서 다시 확인" 결과).
