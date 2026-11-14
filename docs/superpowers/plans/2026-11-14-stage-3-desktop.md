# 3단계 트레이 데스크톱 앱 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 터미널 없이 트레이에 늘 떠 있는 Electron 앱이 서버를 안에서 돌리고, 기다림을 OS 알림·트레이 색으로 알리며, 작은 사무실 창을 띄운다. `/ws`는 읽기 토큰을 가진 앱 창만 본다.

**Architecture:** 서버(`@agent-office/server`)가 빌드된 화면도 정적으로 내보내고 `/ws`에 읽기 토큰을 요구하며, 상태 구독 API를 낸다. 새 앱 `apps/desktop`(electron-vite + electron-builder)의 main 프로세스가 그 서버를 시작하고, 트레이·알림·창·설정을 맡는다. 창은 `http://127.0.0.1:4280/`을 열고 preload 브리지로 토큰을 받는다. 화면은 같은 출처 `/ws`에 붙고, 기기 픽셀 기준 정수 배율로 그린다.

**Tech Stack:** Node 24 · TypeScript 6 strict · Hono 4 + ws · React 19 + Vite 8 + PixiJS 8 · **Electron 45 · electron-vite · electron-builder · @electron/fuses**(새 devDependencies 🔴) · Vitest 5

**Spec:** [docs/superpowers/specs/2026-11-14-stage-3-desktop-design.md](../specs/2026-11-14-stage-3-desktop-design.md) — 실행자는 이 계획과 설계를 함께 읽는다.

## Global Constraints

- hooks(`hooks/*`)와 shared(`packages/shared`)는 바꾸지 않는다. 사용자의 실제 `~/.claude/settings.json`·`~/.agent-office/`에 쓰지 않는다(테스트는 임시 경로).
- 서버는 127.0.0.1만, 포트 4280 고정(설치기가 `server.json`에 적은 값). `/events`는 어떤 경우에도 본문 없는 204. 가리기 전 글은 함수 밖으로 나가지 않는다(S4). 이벤트는 메모리에만(S6). 바깥으로 보내지 않는다(S7). 화면 글은 `textContent`만(S5).
- 새 의존성은 `electron@^45`·`electron-vite`·`electron-builder`·`@electron/fuses` **4개뿐, 모두 `apps/desktop`의 devDependencies**. 런타임 의존성 추가 없음. `npx`로 내려받지 않는다(`pnpm exec`). Electron·빌더가 바이너리를 GitHub에서 받는 것은 설치 때뿐이며 앱 실행 중 바깥 요청 없음.
- pnpm 설정(`node-linker` 등) 바꾸지 않는다. 데스크톱 main은 한 파일로 번들하고 설치 파일에 `node_modules`를 넣지 않는다. `pnpm-workspace.yaml`의 `skills.dirs: []`는 그대로.
- 값(설계 그대로): 읽기 토큰 32바이트 난수(hex), 환경 변수 `AGENT_OFFICE_READ_TOKEN`, 알림 재알림 금지 15000ms, 앱 ID `com.agent-office.app`, 창 최소 320×192 CSS px, 1배율 말풍선 최대 폭 `min(192, 사무실 CSS 폭 × 0.3)`, 텍스처 캐시 상한 512.
- TypeScript strict, `any` 금지, kebab-case, 상대 import에 `.ts`/`.tsx` 확장자.
- 커밋: `type(scope): 한국어 요약 — 세부`, scope는 `web`·`server`·`shared`·`hooks`·`docs` 그리고 이번에 새로 **`desktop`**, 제목 + 빈 줄 + 본문, `Co-Authored-By` 없음, push 금지. 서브에이전트 지시문·보고는 한국어. 파일 하나 250줄 이하, Write/Edit 한 번에 약 150줄 이하. 커밋 전 `pnpm format:check`와 해당 패키지 typecheck·lint·test(·build).
- 작업 브랜치에서 docs를 고치지 않는다 — 예외: Task 8의 에셋 대장 줄. 보안 규칙 S6 문구는 머지 뒤 docs-writer.
- 화면을 확인하려고 임시로 파일을 바꿀 때는 바꾸기 전 파일을 scratchpad에 복사해 두고 그 복사본으로 되돌린다(`git checkout`으로 되돌리지 않음). 띄운 서버·Electron은 자기가 띄운 것만 끄고 포트가 비었는지 확인.

## 브랜치와 순서

| 브랜치 | Task | 시작점 | 앱 |
|---|---|---|---|
| A `stage-3/server` | 1, 2 | `stage-3/plan` | server |
| B `stage-3/web` | 3, 4, 5, 6 | A | web(+루트 dev 스크립트·turbo.json) |
| C `stage-3/desktop` | 7, 8, 9 | A | desktop(새 앱) |

A가 서버 계약(구독·토큰·정적 서빙)을 바꾸므로 먼저 혼자 한다. 그 뒤 B와 C는 앱이 달라 동시에 진행한다(각자 worktree). Task 10(설치판 확인)은 컨트롤러가 B·C를 합친 상태에서. ★② 뒤 A → B → C 순서로 `--ff-only` 머지(C는 B 위로 rebase).

## Review Focus

1. **브라우저로 `http://127.0.0.1:4280/`을 열거나 다른 로컬 프로세스가 `/ws`에 붙음**(토큰 없음·틀림) → 사무실 데이터를 받지 못한다(403). 앱 창은 본다. → Task 1·3 테스트.
2. **`/..%2f`·`/%2e%2e/` 같은 정적 경로 탈출, `/events`·`/ws`와 같은 이름의 파일 요청** → 화면 폴더 밖 파일을 주지 않고, `/events`·`/ws` 동작은 그대로. → Task 1 테스트.
3. **같은 에이전트가 5초 간격으로 질문 → 답 → 질문**(기다림이 연달아) / **앱 시작 직후 이미 기다리는 에이전트** → 알림은 처음 한 번만, 시작 직후 것은 알리지 않음. → Task 9 테스트.
4. **창을 숨긴 채(트레이로) 오래 둠, 그 사이 기다림이 옴** → 알림은 오고 트레이는 노랑, 그리기 루프는 멈춘 채. → Task 9 테스트 + Task 10 측정.
5. **4280을 이미 개발 서버가 쓰는 중에 앱 실행** / **앱을 두 번 실행** → 앱은 죽지 않고 트레이 오류 상태·툴팁 문구 / 두 번째 실행은 기존 창을 연다. → Task 7 테스트(포트 충돌 판정 순수 함수) + Task 10.

---

### Task 1: 서버 — 정적 화면 서빙·허용 Origin 목록·`/ws` 읽기 토큰·상태 구독 (브랜치 A)

**Files:**
- Modify: `apps/server/src/guards.ts`·`guards.test.ts`(Origin 목록), `apps/server/src/app.ts`·`app.test.ts`(정적·토큰), `apps/server/src/server.ts`·`server.test.ts`·`ws.test.ts`(옵션·구독), `apps/server/src/main.ts`(환경 변수 토큰), `apps/server/package.json`(`exports`)
- Create: `apps/server/src/read-token.ts`·`read-token.test.ts`

**Interfaces:**
- Produces:
  - `guards.ts`: `export function isAllowedOrigin(origin: string | undefined, webPorts: readonly number[]): boolean` — 목록의 어느 포트든 `http://127.0.0.1:<p>`·`http://localhost:<p>`면 허용.
  - `read-token.ts`: `export function createReadToken(): string`(32바이트 hex), `export function readTokenMatches(expected: string, provided: string | null): boolean`(상수 시간, 길이 달라도 안전 — 기존 `tokenMatches` 방식).
  - `server.ts` `StartOptions`에 `readToken?: string`, `webPorts?: readonly number[]`(기본 `[DEFAULT_PORTS.web]`), `staticDir?: string`. `RunningServer`에 `subscribe(listener: (agents: readonly AgentView[]) => void): () => void` — 구독 즉시 현재 목록으로 한 번, 이후 `/events` 처리·sweep으로 목록이 바뀔 때마다(브로드캐스트 메시지가 1개 이상일 때) 바뀐 뒤 전체 목록으로. 리스너가 던져도 서버는 계속.
  - `/ws`: Origin·Host 검사 통과 뒤 `readToken`이 주어졌으면 쿼리 `token`을 `readTokenMatches`로 확인, 아니면 403(본문 없음). 버린 이유는 `DropCounter`에 새 이유 `"ws-token"` — `DROP_REASONS` 끝에 추가.
  - 정적: `staticDir`가 있으면 `GET`·`HEAD`로 `/`(→ `index.html`)와 그 폴더의 파일만(`@hono/node-server/serve-static`), `/events`·`/ws`는 정적보다 먼저 등록. 없으면 정적 서빙 없음(지금 동작).
  - `main.ts`: `process.env.AGENT_OFFICE_READ_TOKEN`이 있으면 그 값, 없으면 `createReadToken()`을 `readToken`으로(값은 로그에 쓰지 않음). `webPorts`는 지금처럼 웹 포트 하나.
  - `apps/server/package.json`: `"exports": { ".": "./src/server.ts" }`(desktop이 `startServer`·타입을 import).

- [ ] **Step 1: 실패하는 테스트**
  - `guards`: `isAllowedOrigin("http://127.0.0.1:4280", [4281, 4280])` true, `("http://127.0.0.1:4282", [4281])` false, `(undefined, [4281])` false.
  - `read-token`: 길이 64 hex, 두 번 다름, `readTokenMatches("abc","abc")` true, `("abc", null)`·`("abc","abd")`·`("abc","abcd")` false.
  - `app`/`ws`: `readToken` 주어짐 — 맞는 토큰 쿼리 → 업그레이드되고 snapshot 받음; 토큰 없음·틀림 → 403, `drops.take()["ws-token"] === 1`; Origin 틀림이면 토큰 맞아도 403(순서). `readToken` 없음 → 지금처럼 동작.
  - 정적(`staticDir` = 임시 폴더에 `index.html`·`assets/a.js`): `GET /` → index.html 200, `GET /assets/a.js` 200, `GET /..%2f..%2fpackage.json`·`/%2e%2e/secret` → 404(폴더 밖 안 줌), `POST /events` 동작 그대로 204, `staticDir` 없으면 `GET /` 404. (Review Focus 2)
  - `server`: `subscribe` — 등록 즉시 `[]`로 한 번; `/events`로 이벤트 하나 → 리스너가 그 행 하나를 받음; 해제 뒤엔 안 부름; 리스너가 던져도 다음 이벤트 처리됨.
- [ ] **Step 2:** `pnpm --filter @agent-office/server test` → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** 통과 + server typecheck·lint, `pnpm format:check`.
- [ ] **Step 5: 커밋** — `feat(server): 앱용 서버 — 화면 정적 서빙, /ws 읽기 토큰, 허용 Origin 목록, 상태 구독`

---

### Task 2: 서버 — 글 방향 제어·보이지 않는 서식 문자 지우기 (브랜치 A)

**Files:** Modify `apps/server/src/redact.ts`·`redact.test.ts`

**Interfaces:** `redactAndTruncate` 시그니처 그대로. 마지막 단계(자르기 전)에 U+202A–U+202E, U+2066–U+2069, U+200B–U+200F, U+FEFF를 지운다.

- [ ] **Step 1: 실패하는 테스트** — `"abc\u202Edef"` → `"abcdef"`, `"a\u2066b\u2069"` → `"ab"`, `"\uFEFFx\u200Bz"` → `"xz"`, 평범한 한글·이모지는 그대로, 제어 문자로 길이 80을 넘기던 입력이 지운 뒤 기준으로 잘림. 성능: 제어 문자 20만 개 입력 3회 최소 < 100ms.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + typecheck·lint·format.
- [ ] **Step 5: 커밋** — `fix(server): 말풍선에서 글 방향 제어·보이지 않는 서식 문자 지우기`

---

### Task 3: 화면 — 같은 출처 `/ws`·브리지 토큰, 개발 모드 토큰 프록시 (브랜치 B)

**Files:**
- Modify: `apps/web/src/app.tsx`·`app.test.tsx`, `apps/web/vite.config.ts`·`vite.config.test.ts`, `apps/web/src/env.d.ts`(브리지 타입), 루트 `package.json`(`dev` 스크립트), `turbo.json`(`globalPassThroughEnv`에 `AGENT_OFFICE_READ_TOKEN`)
- Create: `apps/web/src/lib/office/ws-url.ts`·`ws-url.test.ts`, 루트 `scripts/dev.mjs`

**Interfaces:**
- `env.d.ts`: `interface AgentOfficeBridge { readToken(): string; onVisibility(listener: (visible: boolean) => void): () => void }`, `interface Window { agentOffice?: AgentOfficeBridge }`(Task 7의 preload가 이 모양을 그대로 구현).
- `ws-url.ts`: `export function wsUrl(location: Pick<Location, "protocol" | "host">, bridge: AgentOfficeBridge | undefined): string` — `ws://<host>/ws`(https면 wss), 브리지가 있으면 `?token=<encodeURIComponent(readToken())>`.
- `app.tsx`: 스토어 URL을 `wsUrl(window.location, window.agentOffice)`로(지금의 `__AGENT_OFFICE_SERVER_PORT__` 직접 주소 대신).
- `vite.config.ts`: 개발 서버 `server.proxy["/ws"]` → `ws://127.0.0.1:<서버 포트>`, `ws: true`, `process.env.AGENT_OFFICE_READ_TOKEN`이 있으면 프록시 요청 경로에 `?token=` 붙임(`rewrite`); 프록시가 보내는 `Origin`은 `http://127.0.0.1:<웹 포트>` 그대로(서버 허용 목록 개발 포트). `__AGENT_OFFICE_SERVER_PORT__` define이 더 안 쓰이면 지운다.
- `scripts/dev.mjs`: 32바이트 hex 토큰을 만들어 `AGENT_OFFICE_READ_TOKEN`으로 `pnpm exec turbo run dev`를 자식 프로세스로 실행(표준 입출력 상속, 종료 신호 전달, 토큰은 출력하지 않음). 루트 `"dev": "node scripts/dev.mjs"`.

- [ ] **Step 1: 실패하는 테스트** — `wsUrl({protocol:"http:",host:"127.0.0.1:4280"}, undefined)` → `ws://127.0.0.1:4280/ws`; 브리지 토큰 `"a b"` → `...?token=a%20b`; https → wss. `vite.config.test`: 프록시 `/ws` 설정 존재, 환경 변수 있으면 rewrite가 `?token=` 붙임, 없으면 안 붙임. `app.test`: 스토어 URL이 같은 출처.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + web typecheck·lint·build, format. 그리고 `pnpm dev`를 실제로 띄워(백그라운드) 브라우저 `http://127.0.0.1:4281/`에서 "연결됨"이 보이고, `http://127.0.0.1:4280/ws`에 토큰 없이 붙으면 403인지 확인한 뒤 띄운 것만 끄기. (Review Focus 1)
- [ ] **Step 5: 커밋** — `feat(web): 같은 출처 /ws와 앱 브리지 토큰, 개발 모드는 Vite 프록시가 토큰을 붙임`

---

### Task 4: 화면 — 기기 픽셀 기준 정수 배율 (브랜치 B)

**Files:** Modify `apps/web/src/lib/render/scale.ts`·`scale.test.ts`, `apps/web/src/features/office/office-scene.ts`·테스트, `apps/web/src/lib/render/pixi-renderer.ts`, `apps/web/src/lib/render/overlay.ts`·테스트

**Interfaces:**
- `scale.ts`: `export interface ScaleFit { readonly scale: number; readonly cssWidth: number; readonly cssHeight: number }`, `export function fitDeviceScale(cssWidth: number, cssHeight: number, dpr: number): ScaleFit` — `scale = max(1, floor(min(cssWidth·dpr/320, cssHeight·dpr/192)))`(기기 픽셀 배율), `cssWidth = 320·scale/dpr`, `cssHeight = 192·scale/dpr`. dpr이 0·NaN이면 1. 기존 `fitScale`은 이것을 쓰도록 바꾸거나 지운다(호출부 갱신).
- 렌더러: `setScale(fit: ScaleFit, dpr: number)`로 바꿔 backing store = 320·scale × 192·scale 기기 픽셀, CSS 크기 = `fit.cssWidth/Height`(Pixi `resolution`·`autoDensity`로 맞춤 — 빌더가 옵션 확정, 흐림 없음 확인).
- 오버레이: 위치 = 논리 좌표 × `scale/dpr`(CSS px). 글자 크기는 CSS px 고정.
- `office-scene`: `ResizeObserver`(가능하면 `devicePixelContentBoxSize`는 쓰지 않고 CSS 크기 + `devicePixelRatio`로 계산 — 단순)와 `matchMedia(\`(resolution: ${dpr}dppx)\`)` 변화 감지로 다시 맞춤.

- [ ] **Step 1: 실패하는 테스트** — `fitDeviceScale(640,384,1)` → `{scale:2, css 640×384}`; `(640,384,1.25)` → `{scale:2, css 512×307.2}`(800/320=2.5→2); `(800,480,1.25)` → `scale 3`, css 768×460.8; `(960,576,1.5)` → `scale 4`, css 853.33×512; `(100,100,2)` → `scale 1`(최소 1); dpr 0 → 1로. 오버레이: dpr 1.5·scale 3에서 논리 x=100 → CSS 200. `office-scene`: dpr 변화 신호 → `setScale` 다시 부름.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + typecheck·lint·build, format. 브라우저 확대(playwright `page.setViewportSize` + `deviceScaleFactor` 1.25·1.5 새 컨텍스트)로 `?demo=all` 스크린숏을 scratchpad에, 확대해 픽셀 폭이 고른지(같은 색 블록이 모두 같은 크기) 확인.
- [ ] **Step 5: 커밋** — `feat(web): 기기 픽셀 기준 정수 배율 — 125%·150% 화면 배율에서도 픽셀이 고르게`

---

### Task 5: 화면 — 앱 모드 화면 구성·작은 창 말풍선 (브랜치 B)

**Files:** Modify `apps/web/src/features/office/office-view.tsx`·`office-view.module.css`·테스트, `apps/web/src/app.tsx`, `apps/web/src/lib/render/overlay.ts`·`overlay.module.css`·테스트, `apps/web/src/features/office/office-scene.ts`(브리지 `onVisibility`)

**Interfaces:**
- 앱 모드 = `window.agentOffice`가 있음. `OfficeView`에 `mode: "app" | "browser"` prop(앱은 `app.tsx`가 브리지 유무로 정함). `app` 모드: `<h1>`·연결 상태 줄·글 목록 없음, 사무실만 창 전체(가운데, 남는 공간 바닥색), 사무실 전체 `-webkit-app-region: drag`, 연결이 끊기면 오른쪽 아래 구석에 작은 "다시 연결 중" 글자(연결됨이면 숨김). `browser` 모드: 지금 그대로.
- 오버레이: `scale/dpr`(=CSS 배율)이 2 미만이면 **작은 창 규칙** — 말풍선 최대 폭 `min(192, 사무실 CSS 폭 × 0.3)`, `waiting`·`failed`가 아닌 말풍선은 숨김(이름표는 그대로).
- `office-scene`: 브리지가 있으면 `onVisibility(false)`일 때도 ticker를 멈추고 `true`면 시작(`visibilitychange`와 둘 다 — 어느 쪽이든 숨김이면 멈춤).

- [ ] **Step 1: 실패하는 테스트** — 앱 모드 렌더: `h1`·`details` 없음, 연결 끊김이면 구석 문구, 연결됨이면 없음; 브라우저 모드는 그대로(기존 테스트 통과). 오버레이 CSS 배율 1: working 말풍선 숨김, waiting 보임, 최대 폭 = 96(320×0.3); CSS 배율 2: 지금 규칙. 장면: 브리지 `onVisibility(false)` → ticker stop, `true` → start, 문서 hidden이면 브리지 true여도 stop. (Review Focus 4 일부)
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + typecheck·lint·build, format.
- [ ] **Step 5: 커밋** — `feat(web): 앱 창은 사무실만, 작은 창에서는 기다림·막힘 말풍선만`

---

### Task 6: 화면 — 캐릭터 텍스처 캐시 비우기 (브랜치 B)

**Files:** Modify `apps/web/src/lib/render/pixi-renderer.ts`, Create `apps/web/src/lib/render/texture-cache.ts`·`texture-cache.test.ts`

**Interfaces:** `export interface TextureCache<T> { get(key: string, make: () => T): T; retain(liveKeys: ReadonlySet<string>): void; readonly size: number }`, `export function createTextureCache<T>(options: { max: number; dispose: (value: T) => void }): TextureCache<T>` — `retain`은 살아 있는 key 밖의 항목을 `dispose`하고 지움, `get`이 `max`를 넘기면 가장 오래 안 쓴 것부터 `dispose`. 렌더러는 `draw`마다 그 프레임에 쓰인 캐릭터 텍스처 key 집합으로 `retain`(단, 같은 프레임에서 자주 바뀌는 프레임 0/1은 함께 살림 — 빌더가 "그 모습의 모든 프레임 key"를 살아 있는 집합에 넣음). `max = 512`.

- [ ] **Step 1: 실패하는 테스트** — `get` 같은 key 두 번 → `make` 한 번; `retain(new Set(["a"]))` → b를 `dispose`, size 1; max 2에서 a,b,c 순서로 get → a `dispose`; `get("a")` 뒤 c 넣으면 b가 나감(최근 사용).
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + typecheck·lint·build, format.
- [ ] **Step 5: 커밋** — `fix(web): 캐릭터 텍스처 캐시 — 안 보이는 모습은 놓고 상한 512`

---

### Task 7: 데스크톱 — 앱 뼈대·보안·서버 시작·창·브리지 (브랜치 C)

**Files:** Create `apps/desktop/package.json`, `electron.vite.config.ts`, `electron-builder.yml`, `tsconfig.json`(+ node용), `eslint`·`vitest` 설정(저장소 관례), `src/main/index.ts`(접착), `src/main/app-security.ts`, `src/main/server-host.ts`·`server-host.test.ts`, `src/main/window.ts`, `src/main/window-state.ts`·`window-state.test.ts`, `src/main/settings.ts`·`settings.test.ts`, `src/preload/index.ts`, `build/after-pack-fuses.ts`(또는 builder `afterPack` 훅)

**Interfaces:**
- `package.json`: 이름 `@agent-office/desktop`, `"main": "out/main/index.js"`, scripts `dev`(electron-vite dev — 개발용, 서버 4280을 앱이 띄우므로 `pnpm dev`와 동시에 쓰지 않음을 README 대신 package.json `description`에 한 줄), `build`(electron-vite build), `dist`(`pnpm --filter web build` 결과를 `resources/web`으로 넣어 electron-builder `--win nsis`), `typecheck`·`lint`·`test`. devDependencies: `electron@^45`·`electron-vite`·`electron-builder`·`@electron/fuses`(+ 이미 저장소에 있는 typescript·vitest 등은 워크스페이스 방식대로). dependencies: `@agent-office/server`·`shared`(`workspace:*`) — main 번들에 들어가므로 설치 파일에는 `node_modules` 불필요(`files`에서 제외).
- `server-host.ts`: `export type ServerHostState = { kind: "running"; port: number } | { kind: "port-in-use"; port: number } | { kind: "failed"; message: string }`, `export function classifyStartError(error: unknown, port: number): ServerHostState`(`EADDRINUSE` → port-in-use, 그 밖 → failed, message는 고정 문구 — 에러 원문을 툴팁에 넣지 않음), `export async function startEmbeddedServer(options: { port: number; staticDir: string; readToken: string; tokenHome: string }): Promise<{ state: ServerHostState; running: RunningServer | null }>` — `startServer(port, { getToken: createTokenProvider(tokenHome), readToken, webPorts: [port], staticDir })`(서버의 기존 `createTokenProvider`·`agentOfficeHome` 재사용 — hook 토큰은 지금처럼 파일에서 읽기).
- `window-state.ts`: `export interface WindowState { x: number; y: number; width: number; height: number; alwaysOnTop: boolean }`, `export function restoreBounds(saved: WindowState | null, displays: readonly { x: number; y: number; width: number; height: number }[], primaryWorkArea: {...}): WindowState`(저장된 영역이 어느 디스플레이와도 겹치지 않거나 저장값 없음 → 주 작업 영역 오른쪽 아래, 크기 기본 640×384 CSS, 최소 320×192), `parseWindowState(raw: unknown): WindowState | null`(모양 틀리면 null).
- `settings.ts`: `export interface Settings { notifyWaiting: boolean; notifyDone: boolean; openAtLogin: boolean }`, 기본 `{true,false,false}`, `parseSettings(raw: unknown): Settings`(틀린 필드는 기본값). 파일 읽기·쓰기는 `index.ts`가 `app.getPath('userData')`에 원자적 쓰기(임시 파일 → rename).
- `app-security.ts`: `export const WEB_PREFERENCES` 상수(`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, preload 경로는 접착에서), `export function isAppUrl(url: string, port: number): boolean`(`http://127.0.0.1:<port>/`로 시작하는지 — 접착에서 `will-navigate`·`setWindowOpenHandler`·IPC 보낸 쪽 확인에 사용), `export const CSP`(설계 §3.2 문자열, 서버 응답 헤더 대신 `session.webRequest.onHeadersReceived`로 붙임).
- `preload/index.ts`: `contextBridge.exposeInMainWorld("agentOffice", { readToken, onVisibility })` — `readToken()`은 `ipcRenderer.sendSync("agent-office:read-token")`(main은 보낸 프레임 URL이 `isAppUrl`일 때만 토큰을 돌려주고 아니면 빈 문자열), `onVisibility(listener)`는 `"agent-office:visibility"` IPC 구독(해제 함수 반환). 토큰을 시작 인자(`additionalArguments`)로 넘기지 않는다 — 프로세스 명령줄은 같은 사용자의 다른 프로그램이 읽을 수 있다. 토큰 변수를 `window`에 직접 두지 않음. Task 3의 `AgentOfficeBridge` 모양 그대로.
- `index.ts`(접착, 단위 테스트 없음 — Task 10에서 확인): `app.setAppUserModelId("com.agent-office.app")`, `requestSingleInstanceLock`(두 번째 실행 → 기존 창 보이기), 읽기 토큰 `createReadToken()`, 서버 시작(`staticDir` = 패키지면 `process.resourcesPath/web`, 개발이면 `apps/web/dist`), 창 만들기(`frame: false`, 최소 크기, `show: false`, `backgroundThrottling` 기본), `close` → `hide`(끝내기 메뉴에서만 진짜 종료), 숨김/보임 때 렌더러에 `onVisibility` 신호, 창 상태 저장(이동·크기 바뀜 디바운스), 권한 요청 모두 거부. 트레이·알림은 Task 8·9에서 붙인다(이 Task에선 트레이 없이 창만 — 개발 확인용으로 앱 시작 시 창 보이기).
- fuses: 패키징 뒤 `@electron/fuses`로 RunAsNode·NodeOptions·NodeCliInspect 끔, OnlyLoadAppFromAsar·EmbeddedAsarIntegrityValidation 켬.

- [ ] **Step 1: 실패하는 테스트** — `classifyStartError({code:"EADDRINUSE"},4280)` → port-in-use(Review Focus 5); 다른 에러 → failed(고정 문구, 원문 없음). `restoreBounds`: null → 주 화면 오른쪽 아래 640×384; 저장값이 사라진 모니터 좌표 → 기본 위치; 정상 저장값 → 그대로; 너무 작음 → 320×192로. `parseWindowState`·`parseSettings` 틀린 모양. `isAppUrl`: `http://127.0.0.1:4280/` true, `http://127.0.0.1:4280.evil.com/`·`https://example.com`·`file:///` false.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/desktop test`(Electron 없이 순수 모듈만).
- [ ] **Step 3: 구현** — 의존성 설치(`pnpm --filter @agent-office/desktop add -D electron@^45 electron-vite electron-builder @electron/fuses`). 설치 스크립트·Agent Skill 대기 목록(`node_modules/.modules.yaml`의 `pendingBuilds`·`pendingSkills`) 보고서에. Electron 바이너리 설치 스크립트가 필요하면 pnpm `onlyBuiltDependencies`(또는 pnpm 12의 `permissions.<pkg>.build: true`)로 **`electron` 하나만** 허용하고 보고서에 근거를 적는다.
- [ ] **Step 4:** 통과 + desktop typecheck·lint·test·build(electron-vite build), format. 그리고 `pnpm --filter web build` 뒤 `pnpm --filter desktop dev`(또는 build 결과 실행)로 창이 사무실을 띄우고 "연결됨"(앱 모드라 표시 없음)·실제 이벤트가 보이는지, 브라우저로 4280을 열면 사무실이 안 붙는지 확인(개발 서버가 떠 있지 않은 상태에서), 띄운 것만 끄기.
- [ ] **Step 5: 커밋** — `feat(desktop): Electron 앱 뼈대 — 서버 내장, 보안 설정·fuses, 테두리 없는 사무실 창, 읽기 토큰 브리지`

---

### Task 8: 데스크톱 — 트레이 아이콘·메뉴·설정 (브랜치 C)

**Files:** Create `apps/desktop/src/main/tray-state.ts`·`tray-state.test.ts`, `apps/desktop/src/main/tray-icons.ts`·`tray-icons.test.ts`(직접 그린 픽셀 배열 → RGBA), `apps/desktop/src/main/tray.ts`(접착); Modify `apps/desktop/src/main/index.ts`, `docs/operations/asset-provenance.md`(트레이 아이콘 줄 — **첫 커밋에**)

**Interfaces:**
- `tray-state.ts`: `export type TrayState = "none" | "working" | "waiting" | "error"`, `export function trayStateOf(agents: readonly AgentView[], server: ServerHostState): TrayState`(우선순위: 서버 running 아님 → error, waiting 하나라도 → waiting, working 하나라도 → working, 아니면 none), `export function trayTooltip(agents, server): string`(예 `에이전트 사무실 — 기다림 2 · 일함 1`, 없음 `에이전트 사무실 — 쉬는 중`, 포트 충돌 `에이전트 사무실 — 4280 포트를 다른 프로그램이 쓰고 있어요`, 실패 `에이전트 사무실 — 서버를 시작하지 못했어요`).
- `tray-icons.ts`: 상태 4가지 × 크기 16·32(Windows 고DPI) 픽셀 배열(2단계 `SpriteDef`·팔레트 형식을 `apps/desktop` 안에 작게 다시 쓰거나 web의 `sprite.ts`를 import — 빌더가 결정, 새 의존성 없음), `export function trayIconRgba(state: TrayState, size: 16 | 32): { width: number; height: number; data: Uint8ClampedArray }`. 모양 차이: none 빈 책상, working 타이핑 손, waiting 노랑 #ffd23f 배지 + 손, error 빨강 ×.
- `tray.ts`(접착): `nativeImage.createFromBuffer`/`createFromBitmap`로 아이콘, 서버 `subscribe`로 상태 바뀔 때만 아이콘·툴팁 갱신, 왼쪽 클릭 = 창 토글, 오른쪽 메뉴 = 창 열기 · 항상 위(체크) · 기다림 알림(체크) · 끝남 알림(체크) · 로그인 시 시작(체크, `app.setLoginItemSettings`) · 끝내기. 체크 바뀌면 `settings.json`·`window-state.json` 저장.

- [ ] **Step 1: 실패하는 테스트** — `trayStateOf` 우선순위 4가지(+서버 port-in-use면 waiting이 있어도 error), `trayTooltip` 문구 4가지, `trayIconRgba` 4상태×2크기가 크기 맞고 서로 다름(픽셀 배열 비교), waiting 아이콘에 #ffd23f 픽셀이 있음.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + typecheck·lint·test·build, format. 실제 앱을 띄워 트레이 아이콘·툴팁·메뉴를 스크린숏(Windows 트레이 영역 — playwright로는 안 되니 `PowerShell`의 화면 캡처나 Electron `desktopCapturer` 없이: 개발 때만 아이콘 PNG를 scratchpad에 써서 확인해도 됨).
- [ ] **Step 5: 커밋** — `feat(desktop): 트레이 — 상태 4가지 아이콘(색·모양), 툴팁, 메뉴·설정 저장`

---

### Task 9: 데스크톱 — 기다림 알림 (브랜치 C)

**Files:** Create `apps/desktop/src/main/notify-decider.ts`·`notify-decider.test.ts`, `apps/desktop/src/main/notifier.ts`(접착); Modify `index.ts`

**Interfaces:**
- `notify-decider.ts`: `export interface NotifyDecision { readonly key: string; readonly kind: "waiting" | "done"; readonly title: string; readonly body: string }`, `export function createNotifyDecider(options: { cooldownMs: number }): { next(agents: readonly AgentView[], now: number, settings: Pick<Settings, "notifyWaiting" | "notifyDone">): readonly NotifyDecision[] }` — **첫 호출은 기준선만 잡고 아무것도 알리지 않음**(앱 시작 직후 것); 이후 어떤 key가 `waiting`이 아니다가 `waiting`이 되면 waiting 알림(같은 key가 마지막 알림 뒤 `cooldownMs` 안이면 생략); `done`으로 바뀌면 done 알림(설정 꺼짐이면 생략, 같은 쿨다운); 사라진 key의 기록은 지움. 제목 `에이전트 사무실`, 본문 `<label> — <bubble 또는 상태 기본 문구>`(label은 메인이면 폴더, 서브면 agentType — 2단계 `CharacterFrame.label`과 같은 규칙), 80자. `cooldownMs = 15000`.
- `notifier.ts`(접착): 서버 `subscribe` → `decider.next` → `new Notification({ title, body, silent: false })`, 클릭 → 창 보이고 앞으로. 창이 보이고 포커스 중이어도 알린다(곁눈질 앱 — 다른 모니터 등). `Notification.isSupported()`가 아니면 아무것도 안 함.

- [ ] **Step 1: 실패하는 테스트** (Review Focus 3·4) — 첫 호출에 이미 waiting인 행 → `[]`; 두 번째 호출에 working → waiting → waiting 알림 1개(본문에 라벨·말풍선); 5초 뒤 working, 다시 5초 뒤 waiting → `[]`(쿨다운); 16초 뒤 다시 waiting → 1개; `notifyWaiting:false` → `[]`; done 전환은 `notifyDone:false`면 `[]`, true면 1개; key가 사라졌다가 다시 오면 새 key처럼; 본문 80자 넘으면 자름; 빈 말풍선 waiting → "기다리는 중".
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 + typecheck·lint·test·build, format.
- [ ] **Step 5: 커밋** — `feat(desktop): 기다림 알림 — 시작 직후 제외, 같은 에이전트 15초 재알림 금지, 끝남 알림은 설정`

---

### Task 10: 설치판 확인 (컨트롤러)

- [ ] **Step 1:** A·B·C를 합친 확인용 worktree(커밋하지 않음)에서 전체 검사 `pnpm format:check && pnpm turbo run typecheck lint test build --force` 3회 연속.
- [ ] **Step 2: 설치 파일** — `pnpm --filter @agent-office/desktop dist`로 NSIS 설치 파일, `@electron/fuses` 읽기로 fuses 적용 확인, 설치 파일 크기·`node_modules` 미포함 확인.
- [ ] **Step 3: 설치·실행**(개발 서버가 떠 있지 않은 상태) — 트레이 4상태(실제 세션으로 없음·일함·기다림, 개발 서버를 먼저 띄워 오류), 실제 Claude Code 세션(설치된 hook)에서 질문 창 → OS 알림 → 클릭 → 창, 같은 세션 연달아 기다림 → 알림 한 번, 항상 위, 창 닫기 = 숨김, 숨긴 동안 CPU(작업 관리자 수치 — PowerShell `Get-Process`의 CPU 증가량), 단일 인스턴스, 브라우저로 `127.0.0.1:4280`(토큰 없음) → 사무실 데이터 안 붙음, Windows 배율 125%·150% 스크린숏(가능하면 — 시스템 설정을 바꾸지 않고 확인할 수 없으면 Task 4의 브라우저 deviceScaleFactor 결과로 대신하고 그렇게 적음).
- [ ] **Step 4:** 앱 끝내기·제거(NSIS 제거 프로그램, `userData` 폴더 지워짐 확인), 띄운 것 정리, 포트 비었는지.

### 마무리
Task마다 `reviewer`(항상) + `security`(Task 1·2·3·7·9 필수 — 서버 경계·가리기·토큰·Electron 보안·알림 글) → 최종 전체 리뷰(가장 성능 좋은 모델) → ★② 한 번(설치판 스크린숏·알림 확인·리뷰 요약·정한 것) → A → B → C `--ff-only` 머지·push → worktree·브랜치 삭제 → `docs-writer`(로드맵 3단계 완료, PRD, 보안 규칙 S1·S2(읽기 토큰·허용 Origin 목록·개발 모드 한계)·S6(앱 설정 파일)·S7(Electron·fuses), 백엔드·프론트엔드 규칙, 새 ADR 003(데스크톱 스택 — Electron 45·electron-vite·electron-builder·서버가 화면 서빙·토큰), CLAUDE.md 명령어(`pnpm --filter desktop dev`·`dist`) — 사용자 확인 뒤).
