# 5단계 3D 사무실 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 픽셀아트(PixiJS) 사무실을 three.js 저폴리 아이소메트릭 디오라마로 바꾼다 — 사람 캐릭터, 에셋 애니메이션 몸짓, 창에 꽉 차는 직교 카메라. 4단계의 감독·팀 배정·쉬기·말풍선 규칙은 그대로 쓰고, 기본 창은 OS 배율과 무관한 CSS 크기로 연다.

**Architecture:** 논리 좌표(480×288, 타일 16)를 그대로 바닥 평면으로 쓴다(월드 x = 논리 x / 16, z = 논리 y / 16). 감독(`lib/render/director.ts`)이 지금처럼 `CharacterFrame[]`을 내고, 새 렌더러 폴더 `lib/render3d/`가 그 프레임으로 캐릭터 위치·방향·클립을 정한다. 카메라 맞춤·투영은 three 없는 순수 모듈(`lib/render/view-fit.ts`)이 계산하고, 렌더러와 DOM 오버레이(말풍선·이름표·팻말)가 같은 값을 쓴다. 데스크톱은 기본 창 크기를 DIP 기준으로 바꾼다.

**Tech Stack:** Node 24 · TypeScript 6 strict · React 19 + Vite 8 + **three r187**(`three@^0.187.0`, `@types/three@^0.187.0`) · Electron 45 · Vitest — `pixi.js` 제거

**Spec:** [docs/superpowers/specs/2026-11-15-stage-5-3d-office-design.md](../specs/2026-11-15-stage-5-3d-office-design.md) + 시제품 자료 [`2026-11-15-stage-5-3d-office/`](../specs/2026-11-15-stage-5-3d-office/)(`spike-main.js.txt`가 카메라·조명·색 기준). 실행자는 이 계획과 설계를 함께 읽는다. 설계가 "빌더"에게 맡긴 것 중 이 계획이 정한 것은 그 Task에 적었다.

## Global Constraints

- 영향: **web**(Task 1~3·5~8) · **desktop**(Task 4). server·shared·hooks는 바꾸지 않는다(이벤트 계약 그대로, hook 다시 설치 없음).
- 🔴 승인 필수: **새 의존성**(`three`·`@types/three`, Task 1), **새 에셋**(3D 모델, Task 2 — 그 Task 첫 커밋에 에셋 대장 줄 먼저), **main 머지**. CSP(`apps/desktop/src/main/app-security.ts`의 `CSP`)는 **바꾸지 않는다** — 안 그려지면 멈추고 보고(BLOCKED). 그 밖의 docs는 작업 브랜치에서 고치지 않는다(머지 뒤 docs-writer).
- **렌더러 경계**: `three`·`three/addons/*`는 `apps/web/src/lib/render3d/` 안에서만 import한다. `lib/render/`는 `render3d`를 import하지 않는다(감독·팀 배정·쉬기·말풍선 배치·투영 계산은 렌더러를 모른다). 화면 코드(`features/office/office-view.tsx`)는 `render3d/three-renderer.ts`를 **동적 `import()`로만** 부른다(three는 별도 청크). Task 1이 ESLint `no-restricted-imports`로 이 규칙을 건다. `render3d`의 three를 쓰는 테스트는 jsdom(WebGL 없음)에서 도는 것만 — `WebGLRenderer`는 테스트하지 않고 스크린숏으로 확인한다.
- **CSP 안에서 도는 에셋**(앱 CSP: `default-src 'self'`, `connect-src 'self' ws://127.0.0.1:4280`, `img-src 'self' data:`): glTF는 같은 출처 파일로만 읽는다. glTF 안에 박힌 이미지(`images[].bufferView` — GLTFLoader가 `blob:` URL을 만들어 `fetch`하므로 `connect-src`에 막힌다)·`data:` URI·`http(s)://` URI 금지, 텍스처는 별도 PNG 파일. Vite가 작은 에셋을 `data:` URL로 넣지 않게 한다(Task 2). Draco·Meshopt·Basis 압축 금지. 바깥 요청 0(S7).
- 값(설계 그대로): 논리 사무실 **480×288**·타일 16 그대로, 월드 1 = 1타일, 기본 창 **CSS 960 × (576 + 32)**(OS 배율 무관), 최소 창 **CSS 480 × (288 + 32)**, 작은 창 = **사무실 영역 CSS 폭 < 720**(`SMALL_OFFICE_CSS_WIDTH`, 빌더가 실제 창을 보고 바꾸면 근거 보고), 그리기 **30fps 상한**, `setPixelRatio(min(devicePixelRatio, 2))`, 에셋 합계 **5 MB 이하**(`5 × 1024 × 1024` 바이트), 시제품 빛 `HemisphereLight('#fff1dc','#5a4a3e',1.15)` + 해 `DirectionalLight('#ffe0b8',2.6)` (5,10,4 방향) + 보조 `DirectionalLight('#b9cdf5',0.45)` (-6,5,8 방향), 카메라 방향 `normalize(1, 0.86, 1)`, 맞춤 여유 1.04. 4단계 값(`MIN_POSE_MS` 600, 걷기 초당 4.5타일, 쉬기 600 000ms, 말풍선 최대 폭 192·작은 창 `min(192, 사무실 CSS 폭 × 0.3)`, 데모 주기 8000ms)은 바꾸지 않는다.
- 상태색은 오버레이 CSS 값 그대로: 기다림 노랑 `#ffd23f`, 막힘 빨강 `#c2413a`, 끝남 초록 `#4e7447`. 모니터 화면·머리 위 아이콘도 이 색.
- S5: 말풍선·이름표·팻말·`+N`·`+N팀`은 `textContent`만. 아이콘 SVG는 `createElementNS`·`setAttribute`로만 만든다(`innerHTML` 금지). DOM 쓰기는 값이 바뀔 때만(`overlay-tag.ts`의 `write` diff), 투영 좌표는 정수 CSS px로 반올림해 쓴다. 매 틱 레이아웃 읽기 금지(말풍선 폭은 글이 바뀔 때만).
- 그리는 경로는 모르는 key·자세·모델·클립에 던지지 않는다 — 빼고 그리거나 대체(캡슐·기본 자세)로 그린다.
- TypeScript strict, `any` 금지, kebab-case, 상대 import에 `.ts` 확장자. **새 파일·고친 파일 모두 250줄 이하**, Write/Edit 한 번에 약 150줄 이하.
- **Write/Edit 파라미터에 역슬래시-u 뒤 16진 네 자리 이스케이프를 쓰지 않는다**(실제 보이지 않는 문자로 바뀐다). 필요하면 `String.fromCharCode(0x…)`. 커밋 전 바꾼 파일을 node 코드포인트 스캔으로 제어·보이지 않는 문자 검사.
- `npx` 금지(`pnpm exec`). 사용자 실제 `~/.claude`·`~/.agent-office`에 쓰지 않는다. 받은 zip·일회용 스크립트·스크린숏은 scratchpad에만.
- **설치된 앱이 4280을 쓰고 있다.** 서버(4280)를 띄우는 확인은 하지 않는다. 개발 화면 확인은 Vite(4281)만. 설치판 교체는 Task 1·9에서만(교체 전 앱 종료·4280 빈 것 확인). 어떤 포트든 띄우기 전 `Get-NetTCPConnection -LocalPort <p> -ErrorAction SilentlyContinue`로 비었는지 보고, 자기가 띄운 것만 끈다.
- 커밋: `type(scope): 한국어 요약 — 세부`, scope `web`·`desktop`·`docs`, `Co-Authored-By` 없음, push 금지. 서브에이전트 지시·보고는 한국어. 커밋 전 `pnpm format:check`와 해당 패키지 `typecheck`·`lint`·`test`(web·desktop은 `build`까지): `pnpm --filter @agent-office/<패키지> <명령>`. 브랜치는 모든 커밋에서 전체 검사(`pnpm turbo run typecheck lint test build`)가 통과해야 한다(이 계획의 순서가 그렇게 짜여 있다).
- 화면 확인용 임시 수정은 바꾸기 전 파일을 scratchpad에 복사해 두고 그 복사본으로 되돌린다(`git checkout`으로 되돌리지 않음).

### 화면 확인(공통 절차)

- **A. 데모 화면(개발 서버)** — 4281이 빈 것 확인 → `pnpm --filter @agent-office/web dev` 백그라운드(Vite만). playwright-cli로 `http://127.0.0.1:4281/?demo=all`·`?demo=cycle` 브라우저 모드. 앱 모드 흉내: `run-code`로 새 context(배율 흉내 없음 — `deviceScaleFactor`를 주지 않는다), `addInitScript`로 `window.agentOffice = { readToken: () => "", onVisibility: () => () => {} }`, viewport **960×608**(기본 창)·**480×320**(최소)·**1920×1009**(최대화 근처)·**1920×420**(아주 넓은 비율). 이 PC의 실제 배율(250%)은 설치판 창(B'·Task 9)에서만 본다.
- **B. CSP 확인(렌더러·에셋을 건드린 Task)** — Vite를 끄고 `pnpm --filter @agent-office/web build` → `pnpm --filter @agent-office/web preview` 백그라운드(4281, 빌드된 번들 — 데모는 DEV 전용이라 빈 사무실이지만 렌더러·에셋 로딩은 다 돈다). `run-code`: `page.route("**/*")`에서 `route.fetch()` 응답에 `Content-Security-Policy` 헤더(`app-security.ts`의 `CSP` 문자열 그대로)를 붙여 `route.fulfill`, `addInitScript`로 `securitypolicyviolation` 이벤트를 배열에 모음, `page.on("request")`로 URL 모음 → `http://127.0.0.1:4281/` 열고 5초 → **위반 0**, `/ws` 말고 실패한 요청 0, 모든 요청이 `http://127.0.0.1:4281/`로 시작, 스크린숏.
- **B'. 설치판(Task 1·9만)** — 설치된 앱을 트레이 "끝내기"로(안 되면 `Stop-Process -Name "agent-office"`) 끄고 4280 빈 것 확인 → 처음이면 `pnpm --filter @agent-office/desktop exec install-electron` → `pnpm --filter @agent-office/desktop dist` → `apps/desktop/dist/`의 설치 파일을 `/S`로 설치·실행 → 창을 띄우고 `powershell -ExecutionPolicy Bypass -File C:/Users/tlswl/AppData/Local/Temp/claude/C--Users-tlswl-workspace-agent-office/85fd484e-111d-42ae-bcf2-cb0786651f04/scratchpad/shot4.ps1 <out.png>`(SetProcessDPIAware + PrintWindow, **자기 창만** — 화면 전체 캡처 금지).
- 파일은 scratchpad `stage-5/task-<N>-<장면>.png`. 보고서에 경로와 눈으로 본 점. 띄운 Vite·preview를 끄고 4281이 빈 것 확인.

## 브랜치와 순서

| 브랜치 | Task | 시작점 | 앱 |
|---|---|---|---|
| `stage-5/office-3d` | 1~8(차례대로) | `stage-5/plan` | web(+ Task 4 desktop, + Task 2 에셋 대장 줄) |
| — | 9 | 위 브랜치 끝 | 확인만(컨트롤러) |

근거: web 안에서는 나누지 않는다(병렬 규칙). desktop Task 4는 이음새 테스트(`apps/desktop/src/main/window-scale-seam.test.ts`)가 web의 새 `view-fit.ts`를 import하고, 그 테스트가 옮겨 간 뒤에야 web `scale.ts`를 지울 수 있어 **같은 브랜치, Task 3 바로 뒤**에 둔다. 이 순서면 모든 커밋에서 전체 검사가 통과한다(이음새가 깨지는 구간 없음). Task 1이 BLOCKED면 Task 2(에셋 받기)를 시작하지 않는다.

머지(★② 뒤): 최신 main 위로 `git rebase main` → `pnpm format:check && pnpm turbo run typecheck lint test build` → main 폴더에서 `git merge --ff-only stage-5/office-3d` → `git push origin main`.

## Review Focus

1. **에셋 로딩 실패·지연**(파일 하나가 404·깨짐, 느린 디스크) → 방·바닥은 바로 그려지고, 없는 가구는 빠지고, 캐릭터 모델이 없으면 캡슐 대체로라도 보인다. 화면이 죽거나 에러 경계로 내려가지 않는다. → Task 2 `asset-loader.test.ts`, Task 5 `furniture.test.ts`, Task 6 `character-view.test.ts`.
2. **창 크기 극단**(최소 480×288, 최대화 1920×1009, 아주 넓음 3840×600, 아주 높음 300×2000, 숨김 중 0×0) → 방 전체(벽 포함)가 늘 들어오고 가운데, 값에 NaN 없음, 작은 창 규칙이 폭 720에서 정확히 갈림. → Task 3 `view-fit.test.ts`, Task 7 `overlay-3d.test.ts`.
3. **캐릭터가 많음**(보이는 24 + 숨은 팀 40) → 3D 객체·애니메이션 믹서는 보이는 24개만, 같은 프레임이 반복되면 새로 만들지 않고 DOM 쓰기 0. → Task 6 `character-pool.test.ts`, Task 7 `overlay-3d.test.ts`.
4. **같은 key는 늘 같은 외형**, 24명 안에서 외형 8가지 이상 → Task 6 `look.test.ts`.
5. **애니메이션 클립이 없거나 일부만 있음** → 그 자세에 가장 가까운 클립, 그마저 없으면 기본 자세(바인드 포즈)로, 던지지 않음. → Task 6 `clip-table.test.ts`.

---

### Task 1: three 의존성·렌더러 뼈대·설치판 CSP 확인 🔴(새 의존성)

**Files:**
- Modify: `apps/web/package.json`·`pnpm-lock.yaml`(`three` dependencies, `@types/three` devDependencies 추가, `pixi.js` 제거), `pnpm-workspace.yaml`(`permissions.pixi.js` 지움), `eslint.config.js`(렌더러 경계), `apps/web/src/features/office/office-view.tsx`(기본 렌더러를 three로), `office-scene.ts`·`office-scene-test-kit.ts`·`office-scene.test.ts`·`office-view.test.tsx`(`OfficeRenderer` import 경로·pixi 언급), `apps/web/src/app.test.tsx`(가짜 모듈 경로)
- Create: `apps/web/src/lib/render/office-renderer.ts`(인터페이스), `apps/web/src/lib/render3d/frame-loop.ts`·`frame-loop.test.ts`, `apps/web/src/lib/render3d/three-renderer.ts`, `apps/web/src/lib/render3d/room.ts`
- Delete: `apps/web/src/lib/render/pixi-renderer.ts`, `bake-cache.ts`·`bake-cache.test.ts`, `texture-cache.ts`·`texture-cache.test.ts`, `scene-plan.ts`·`scene-plan.test.ts`(셋 다 pixi 렌더러만 쓰던 것 — 고아가 되지 않게 함께)

**Interfaces:**
- Produces:
  - `office-renderer.ts`: `export interface FrameTicker { add(fn: () => void): void; start(): void; stop(): void; readonly started: boolean }`, `export interface OfficeRenderer { draw(frames: readonly CharacterFrame[]): void; setScale(fit: ScaleFit): void; readonly ticker: FrameTicker; destroy(): void }` — 지금 `pixi-renderer.ts`의 모양 그대로 옮김(Task 3이 `setScale`을, Task 6이 `draw`를 바꾼다).
  - `frame-loop.ts`: `export const MAX_FPS = 30`, `export function createFrameLoop(options: { maxFps: number; requestFrame: (cb: (time: number) => void) => number; cancelFrame: (id: number) => void }): FrameTicker` — rAF마다 `time − 마지막 실행 ≥ 1000 / maxFps − 1`일 때만 더한 함수들을 부른다(60Hz 화면에서 정확히 30). `start`를 두 번 불러도 rAF 사슬은 하나, `stop`은 대기 중인 rAF를 취소.
  - `three-renderer.ts`: `export async function mountThreeRenderer(host: HTMLElement, options: { reducedMotion: boolean }): Promise<OfficeRenderer>` — `WebGLRenderer({ antialias: true, powerPreference: "low-power" })`, 캔버스를 host에 붙임, 장면·직교 카메라(이 Task에서는 방 상자를 담는 고정 구도 — Task 3이 `view-fit`으로 바꾼다), `createFrameLoop`(`MAX_FPS`), `draw`는 `renderer.render` 한 번, `destroy`는 루프 멈춤·geometry/material dispose·`renderer.dispose()`·캔버스 제거. WebGL을 못 만들면 reject(지금처럼 에러 경계가 받는다).
  - `room.ts`: `export function buildRoom(): Group` — 이 Task에서는 바닥(30×18 평면) + 상자 하나 + `HemisphereLight`(시제품 값). 이 파일이 Task 3에서 디오라마 바닥·받침·빛으로 자라고, 상자는 그때 지운다.
  - `office-view.tsx`: `mountThree(host)` = 동적 `import("../../lib/render3d/three-renderer.ts")` 뒤 `mountThreeRenderer(host, { reducedMotion: prefersReducedMotion() })`. `mountPixi`는 지운다.
  - `eslint.config.js`: `apps/web/src/**/*.{ts,tsx}`(단 `apps/web/src/lib/render3d/**` 제외)에 `no-restricted-imports` — patterns `three`·`three/*`(메시지 "three는 lib/render3d/ 안에서만"), `apps/web/src/lib/render/**`에는 `**/render3d/**`도 금지.

- [ ] **Step 1: 되돌릴 설치 파일 확보** — main 폴더 `apps/desktop/dist/`에 4단계 설치 파일이 있으면 scratchpad `stage-5/rollback/`로 복사, 없으면 이 worktree(아직 main과 같은 코드)에서 `pnpm --filter @agent-office/desktop dist`로 만들어 복사. 사용자가 매일 쓰는 앱을 확인 뒤 바로 되돌리기 위함.
- [ ] **Step 2: 의존성** — `pnpm --filter @agent-office/web add three@^0.187.0`, `add -D @types/three@^0.187.0`(설치 때 더 새 안정판이 있으면 그 판으로 하고 보고), `remove pixi.js`. `node_modules/three`에 `SKILL.md`가 없는지 확인(있으면 `permissions.three.skills: false` 추가). `pnpm-workspace.yaml`의 `pixi.js` 항목 지움.
- [ ] **Step 3: 실패하는 테스트** — `frame-loop.test.ts`(가짜 `requestFrame`이 16.67ms 간격 시각을 줌): 1000ms 동안 더한 함수가 30번(±1); 6.94ms 간격(144Hz)에서도 31번 이하; `stop` 뒤 `requestFrame`이 더 불리지 않고 `cancelFrame`이 대기 id로 불림; `start` 두 번 → 대기 rAF 하나; `started`가 상태를 따름.
- [ ] **Step 4:** web test → 실패 확인.
- [ ] **Step 5: 구현** — 위 Interfaces. `app.test.tsx`는 `./lib/render3d/three-renderer.ts`를 가짜로. 경계 규칙 확인: `lib/render/role.ts`에 임시로 `import "three";`를 넣어(scratchpad 복사본으로 되돌림) `pnpm lint`가 실패하는지 본다.
- [ ] **Step 6:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A(바닥·상자가 보이는지만) + **B(CSP)**.
- [ ] **Step 7: 설치판 확인(B')** — 창 스크린숏에 바닥·상자가 그려지면 통과. 빈 화면·에러 경계 문구면 **BLOCKED** — CSP를 풀지 말고 여기서 멈춰 스크린숏·B 결과와 함께 보고. 통과든 아니든 Step 1의 설치 파일로 되돌려 설치하고 실행(4280에서 다시 도는지 확인).
- [ ] **Step 8: 커밋** — `feat(web): 렌더러를 three.js로 — 의존성 추가, 30fps 루프 뼈대, pixi 제거`

---

### Task 2: 3D 에셋 받기·대장·로더 🔴(새 에셋)

**Files:**
- Modify: `docs/operations/asset-provenance.md`(**이 Task 첫 커밋**, 에셋 파일보다 먼저), `apps/web/vite.config.ts`·`vite.config.test.ts`(`build.assetsInlineLimit`), `apps/web/src/lib/render3d/three-renderer.ts`(마운트 뒤 로딩 시작)
- Create: `apps/web/src/assets/office-3d/**`(모델·텍스처·라이선스 파일), `apps/web/src/lib/render3d/asset-manifest.ts`, `asset-loader.ts`·`asset-loader.test.ts`, `asset-files.test.ts`

**Interfaces:**
- Produces:
  - `asset-manifest.ts`(three import 없음, 모든 URL은 `…?url` import):
    - `export type FurnitureModel` — **실제 받은 모델 이름의 닫힌 유니온**(kebab-case, 예 `"desk" | "chair-desk" | "computer-screen" | …`), `export const FURNITURE_URLS: Readonly<Record<FurnitureModel, string>>`.
    - `export interface CharacterLookSpec { readonly model: string; readonly recolor: Readonly<Record<string, string>> }`(model = URL, recolor = 재질 이름 → hex, 없으면 `{}`), `export const CHARACTER_LOOKS: readonly CharacterLookSpec[]`(8개 이상).
    - `export const ANIMATION_URLS: readonly string[]`(클립만 든 파일 — 모델에 클립이 들어 있으면 `[]`), `export const TEXTURE_URLS: Readonly<Record<string, string>>`(glTF `uri`의 파일 이름 → URL), `export const CHARACTER_CLIPS: readonly string[]`(받은 파일에 실제 있고 Task 6 표가 쓰는 클립 이름), `export const ASSET_BUDGET_BYTES = 5 * 1024 * 1024`.
    - 모델 목록: 시제품이 쓴 것(`spike-main.js.txt`의 `place(...)` 이름 — 책상·의자·모니터·키보드·노트북·책장·책·상자·옷걸이·화분·탁자·쿠션 의자·깔개·소파·커피 탁자·라운지 의자·스탠드·주방장·커피 머신·휴지통·협탁·벽·창문 벽·문 벽) + 파쇄기·우편함·화이트보드·시계·게시판·카운터에 가장 가까운 모델(없으면 Task 5가 코드 도형으로).
  - `asset-loader.ts`: `export interface OfficeAssets { readonly furniture: ReadonlyMap<FurnitureModel, Object3D>; readonly characters: ReadonlyMap<string, Object3D>; readonly clips: readonly AnimationClip[] }`(characters key = `CHARACTER_LOOKS[].model`, clips = 모델 + `ANIMATION_URLS`, 같은 이름은 첫 것만), `export type GltfLoad = (url: string) => Promise<{ scene: Object3D; animations: AnimationClip[] }>`, `export function createGltfLoad(): GltfLoad`(GLTFLoader + `LoadingManager.setURLModifier` — 파일 이름이 `TEXTURE_URLS`에 있으면 그 URL), `export function loadOfficeAssets(load?: GltfLoad): Promise<OfficeAssets>` — **절대 reject하지 않음**, 실패한 파일은 빠지고 `console.error`는 한 번.
  - `three-renderer.ts`: 마운트가 끝나면 `loadOfficeAssets()`를 기다리지 않고 시작해 결과를 들고 있는다(Task 5·6이 쓴다). 로딩이 끝나기 전에도 방은 그려진다.
  - `vite.config.ts`: `build.assetsInlineLimit`을 함수로 — 경로에 `/assets/office-3d/`가 있으면 `false`(늘 파일), 그 밖은 `undefined`(기본).
  - 대장 줄(기존 표 형식): 가구 — 에셋 `apps/web/src/assets/office-3d/furniture/**` · 만든 방법·출처 = Kenney Furniture Kit(받은 페이지 URL·판), 쓰는 모델만 골라 넣고 이름만 kebab-case로 바꿈 · CC0 1.0(동봉 `License.txt` 경로) · 표기 의무 없음 · 증빙 = 동봉 라이선스 파일 + 받은 날 · 넣은 날. 캐릭터 — 고른 팩으로 같은 형식(덜어 낸 것이 있으면 "형태·색 변경 없음, 쓰지 않는 클립·모델만 뺌", 이미지를 꺼냈으면 "박힌 이미지를 같은 PNG 파일로 꺼냄"). 같은 커밋에서 기존 픽셀아트 줄(`sprites/**` 두 줄)에 "4단계까지 사용, 5단계에서 은퇴(코드는 이 단계에서 지움). 머리 위·역할 아이콘 그림은 DOM 아이콘으로 계속 씀(`lib/render/icon-art.ts`)"을 덧붙인다.

- [ ] **Step 1: 받기(저장소 밖)** — playwright-cli 브라우저 자동화로 공식 페이지에서 zip을 scratchpad `stage-5/assets/`에 받는다: kenney.nl `furniture-kit`(Download → 기부 없이 계속), 캐릭터 후보 (a) itch.io Quaternius "Universal Base Characters" + "Universal Animation Library"(1·2) "Download Now" → 기부 없이 다운로드 화면 (b) kenney.nl `mini-characters`. 막히면 원작자가 올린 CC0 원본 공개 미러(GitHub·OpenGameArt)를 쓰고 어디서 받았는지 기록. **사람에게 받아 달라고 하지 않는다.** 받은 zip의 라이선스 문구(`License.txt` 등)를 읽어 CC0인지 확인.
- [ ] **Step 2: 캐릭터 고르기** — 설계 §4 기준을 표로 비교: 공유 골격·애니메이션 재사용, §2.4 동작(앉아 타이핑·걷기·손 들기·고개 젓기/낙담·엄지척/기쁨·소파 앉기·선 채 손짓/만지기)을 클립이나 클립 조합으로 낼 수 있는지, Kenney 가구와 스타일, 외형 8가지 이상(모델 수 × 재질 색 바꾸기), 크기. glTF 안에 박힌 이미지가 있으면 scratchpad 일회용 Node 스크립트(새 의존성 없음, 커밋 안 함)로 PNG 파일로 꺼내고 `uri`로 바꾼다. 5 MB를 넘으면 같은 방식으로 안 쓰는 클립·모델을 뺀다.
- [ ] **Step 3: 대장 커밋** — `docs(docs): 5단계 3D 에셋 대장 — Kenney Furniture Kit·<고른 캐릭터 팩>, 픽셀아트 은퇴 표기`
- [ ] **Step 4: 실패하는 테스트**
  - `asset-files.test.ts`(Node `fs`로 `src/assets/office-3d/`를 읽고 GLB는 헤더·JSON 청크만 파싱): 폴더 합계 ≤ `ASSET_BUDGET_BYTES`; 모든 `.glb`·`.gltf`의 `images[]`에 `bufferView` 없음·`uri`가 `data:`·`http`로 시작하지 않음; 모든 `uri`의 파일 이름이 `TEXTURE_URLS` key(또는 같은 폴더의 `.bin`); `extensionsUsed`에 `KHR_draco_mesh_compression`·`EXT_meshopt_compression`·`KHR_texture_basisu` 없음; `CHARACTER_CLIPS`가 모두 어떤 캐릭터·애니메이션 파일의 `animations[].name`에 있음; 라이선스 파일이 있음; 폴더 안 모델·텍스처가 모두 manifest에서 쓰임(남는 파일 없음); `CHARACTER_LOOKS.length ≥ 8`.
  - `asset-loader.test.ts`(가짜 `GltfLoad`): 한 가구 URL만 reject → 나머지 가구·캐릭터·클립이 다 있고 resolve; 모두 reject → 빈 Map·빈 배열로 resolve, `console.error` 1번; 같은 이름 클립이 두 파일에 있으면 하나만. (Review Focus 1)
  - `vite.config.test.ts`: `/x/src/assets/office-3d/a.png` → `false`, 다른 경로 → `undefined`.
- [ ] **Step 5:** web test → 실패 확인.
- [ ] **Step 6: 구현** — 파일을 넣고 manifest·loader·vite 설정·렌더러 연결.
- [ ] **Step 7:** web test·typecheck·lint·build, format, 전체 검사. 빌드 결과 `apps/web/dist/assets/`에 office-3d 파일이 따로 나오고 JS에 `data:image/png`·`data:model`이 없는지. 화면 확인 **B** — 모든 에셋 URL이 200, 위반 0.
- [ ] **Step 8: 커밋** — `feat(web): 3D 에셋 — Kenney 가구·<캐릭터 팩>, 같은 출처 파일로만 읽는 로더`
- 보고서에: 고른 팩과 비교표·근거, 넣은 모델 목록, `CHARACTER_CLIPS` 전체(이름·길이·반복), 합계 크기.

---

### Task 3: 카메라·방·꽉 차게

**Files:**
- Create: `apps/web/src/lib/render/view-fit.ts`·`view-fit.test.ts`, `apps/web/src/lib/render3d/camera-rig.ts`·`camera-rig.test.ts`
- Modify: `lib/render/office-renderer.ts`(`setScale` → `setViewport`), `lib/render3d/three-renderer.ts`, `lib/render3d/room.ts`(상자 지움, 디오라마), `features/office/office-scene.ts`(배율 대신 맞춤), `office-scene-test-kit.ts`·`office-scene-resize.test.ts`·`office-scene.test.ts`, `features/office/office-view.module.css`

**Interfaces:**
- Produces:
  - `view-fit.ts`(three 없음):
    - `export interface WorldPoint { readonly x: number; readonly y: number; readonly z: number }`, `export interface ScreenPoint { readonly x: number; readonly y: number }`.
    - `export const ROOM = { width: OFFICE_WIDTH / TILE, depth: OFFICE_HEIGHT / TILE, wallHeight: 2.5, baseDepth: 0.5, margin: 0.3 } as const`(30 × 18, 벽·받침 값은 시제품 비율 — 바꾸면 근거 보고), `export const CAMERA_DIRECTION: WorldPoint`(= normalize(1, 0.86, 1)), `export const FIT_PADDING = 1.04`, `export const SMALL_OFFICE_CSS_WIDTH = 720`, `export function isSmallOffice(cssWidth: number): boolean`(`cssWidth < 720`).
    - `export function worldOf(p: Point, height = 0): WorldPoint` = `{ x: p.x / TILE, y: height, z: p.y / TILE }`.
    - `export interface ViewFit { readonly cssWidth: number; readonly cssHeight: number; readonly target: WorldPoint; readonly halfWidth: number; readonly halfHeight: number; readonly pxPerUnit: number; readonly logicalScale: number; readonly small: boolean; project(p: WorldPoint): ScreenPoint }`, `export function fitView(cssWidth: number, cssHeight: number): ViewFit` — 0·음수·NaN 크기는 1로 본다.
    - 맞춤 방법(테스트가 다 정하지 못하는 부분): 방 상자 x `[−margin, width + margin]` · y `[−baseDepth, wallHeight]` · z `[−margin, depth + margin]`의 가운데가 `target`. 카메라 축은 three `lookAt`과 같게 — z축 = `CAMERA_DIRECTION`, x축 = normalize(cross((0,1,0), z축)), y축 = cross(z축, x축). 상자 꼭짓점 8개를 (꼭짓점 − target)·x축/y축으로 내려 가장 큰 절댓값 × `FIT_PADDING`이 반폭·반높이, 그다음 창 비율에 맞춰 짧은 쪽을 늘린다(시제품 `fitCamera`와 같다). `pxPerUnit = cssHeight / (2 × halfHeight)`, `logicalScale = pxPerUnit / TILE`, `project(p)` = (`cssWidth/2 + (p − target)·x축 × pxPerUnit`, `cssHeight/2 − (p − target)·y축 × pxPerUnit`).
  - `camera-rig.ts`: `export function applyViewFit(camera: OrthographicCamera, fit: ViewFit): void` — left/right/top/bottom = ∓halfWidth/±halfHeight, 위치 = target + `CAMERA_DIRECTION` × 50, `lookAt(target)`, near 0.1·far 200, `zoom` 1, `updateProjectionMatrix()`.
  - `OfficeRenderer.setViewport(fit: ViewFit, dpr: number): void`(`setScale` 지움) — three 렌더러는 `setPixelRatio(Math.min(dpr, 2))`(dpr이 0·NaN이면 1), `setSize(fit.cssWidth, fit.cssHeight)`, `applyViewFit`.
  - `room.ts`: `export const ROOM_BACKGROUND`(방 밖 단색 — 제목 띠 `#3a3745`와 어울리는 어두운 색, `scene.background`와 CSS가 같은 값), `buildRoom(): Group` — 나무 판자 바닥(시제품처럼 코드로 그린 `CanvasTexture`, URL 없음), 갈색 받침(`#7a5a44`), 빛 셋(Global Constraints 값, 해는 그림자를 드리우고 그림자 카메라가 방 전체를 덮음 — 굽기는 Task 5). 벽은 Task 5(가구 모델).
  - `office-scene.ts`: `resize()`는 `fitView(viewport.clientWidth, viewport.clientHeight)` → `renderer.setViewport(fit, dpr)`. `alignToDevicePixel`·`fitDeviceScale` 쓰기를 지운다(`watchDpr`는 남김 — 픽셀 비율이 바뀜). 오버레이에는 Task 7까지 임시로 `fit.logicalScale`을 배율로 넘긴다.
  - CSS: `.viewport`·`.appViewport`는 `position: relative; overflow: hidden; background: <ROOM_BACKGROUND>`, `.stage`는 `position: absolute; inset: 0`(캔버스가 영역 전체), 스크롤·`scrollbar-gutter` 지움. `min-height: 288px`는 그대로.

- [ ] **Step 1: 실패하는 테스트**
  - `view-fit.test.ts`: `worldOf({ x: 160, y: 96 })` → `{ x: 10, y: 0, z: 6 }`; `worldOf(DESKS[0].seat, 0.5)` → `{ x: 6.5, y: 0.5, z: 5.6875 }`; 크기 960×576·480×288·1920×1009·3840×600·300×2000 각각 — 방 상자 꼭짓점 8개의 투영이 모두 `[0, W] × [0, H]` 안, 투영 너비/W와 높이/H 중 큰 쪽이 `1 / 1.04` ± 1e-9(방이 드는 가장 큰 확대), 상자 가운데 투영이 (W/2, H/2); `fitView(0, 0)`·`fitView(NaN, 100)` → 모든 수가 유한; `isSmallOffice(719)` true·`(720)` false, `fitView(960, 576).small` false·`fitView(480, 288).small` true; `logicalScale === pxPerUnit / 16`. (Review Focus 2)
  - `camera-rig.test.ts`(three 수학만, WebGL 없음): `fitView(960, 576)`을 `applyViewFit`한 카메라로 방 안 점 10개를 `Vector3.project` → CSS(`(ndc.x + 1) / 2 × W`, `(1 − ndc.y) / 2 × H`)가 `fit.project`와 1e-6 안에서 같음; 1920×420도 같음.
  - `office-scene-resize.test.ts`: viewport 960×576 → 가짜 렌더러 `setViewport`가 `cssWidth` 960·`cssHeight` 576인 fit과 dpr로 불림; ResizeObserver 없으면 window resize로; dpr 바뀜(matchMedia change) → 새 dpr로 다시; dpr 0·NaN → 1. 기기 픽셀 보정(`alignToDevicePixel`) 테스트는 지운다.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A(빈 방 — 4 viewport 모두 방 전체가 보이고 남는 곳은 배경색뿐, 레터박스 띠 없음) + B.
- [ ] **Step 5: 커밋** — `feat(web): 직교 카메라가 창에 꽉 차게 — 방 전체가 드는 최소 확대, 디오라마 바닥·빛`

---

### Task 4: 데스크톱 — 기본 창 CSS 크기·저장값 이전·이음새 테스트

**Files:**
- Modify: `apps/desktop/src/main/window-state.ts`, `window-state.test.ts`, `window-state-title-bar.test.ts`, `index.ts`(`restoreBounds`에 `workArea`만), `window-scale-seam.test.ts`(새 정의로 다시 씀)
- Delete: `apps/web/src/lib/render/scale.ts`·`scale.test.ts`(마지막 사용처인 이음새 테스트가 `view-fit.ts`로 옮겨 감)

**Interfaces:**
- Consumes: `isSmallOffice`·`SMALL_OFFICE_CSS_WIDTH`(Task 3, 테스트에서만 import — main 번들에 web 코드 없음).
- Produces(`window-state.ts`):
  - `export const DEFAULT_SIZE = Object.freeze({ width: 960, height: 576 + TITLE_BAR_HEIGHT })`(CSS px = DIP, OS 배율 무관). `DEFAULT_DEVICE_SIZE`는 지운다. `MIN_SIZE`(480 × 320) 그대로.
  - `export const WINDOW_STATE_VERSION = 2`, `windowStateFile(state)` → `{ ...state, titleBar: TITLE_BAR_HEIGHT, version: WINDOW_STATE_VERSION }`.
  - `export interface SavedWindowState extends WindowState { readonly legacy: boolean }`, `parseWindowState(raw: unknown): SavedWindowState | null` — `version`이 없으면 `legacy: true`, 정수 2면 false, 그 밖의 값(정수가 아님·다른 수)이면 null. `titleBar` 규칙은 그대로.
  - `PrimaryDisplay = { workArea: Rect }`(`scaleFactor` 지움). `restoreBounds(saved: SavedWindowState | null, displays, primary): WindowState` — **이전 판 규칙**: `saved.legacy`이고 폭 < 960 또는 높이 < 608이면(4단계까지의 기본은 기기 픽셀 기준이라 250%에서 480×320으로 저장됐다) 저장된 크기·위치를 버리고 저장값이 없을 때처럼 기본 자리·`DEFAULT_SIZE`(작업 영역 안으로 줄임)로, `alwaysOnTop`만 유지. 그 밖은 지금 규칙 그대로(최소 보정, 어느 모니터에도 안 보이면 기본 위치에 저장 크기).
  - 이음새 테스트가 판정하는 것(새 정의): **기본 창(저장값 없음)의 사무실 영역(창 − 띠 32)이 web의 작은 창 판정에 걸리지 않는다**, 그리고 **최소 창은 걸린다**(규칙이 실제로 갈림). 배율이 아니라 작업 영역 크기로 돈다.

- [ ] **Step 1: 실패하는 테스트**
  - `window-state.test.ts`: `DEFAULT_SIZE` 960×608·`MIN_SIZE` 480×320; 저장값 없음 + 작업 영역 1920×1040 → 960×608 at (1920 − 960 − 16, 1040 − 608 − 16); 작업 영역 1024×592 → 960×592 at y = 작업 영역 y; legacy 480×320 at (600, 300)·`alwaysOnTop: true` → 기본 자리 960×608·`alwaysOnTop: true`; legacy 1200×800 → 그대로; legacy 960×608 → 그대로; `legacy: false` 480×320 → 그대로 480×320; 최소보다 작은 `legacy: false` 320×192 → 같은 x·y에 480×320. 위치 규칙을 보던 기존 테스트(사라진 모니터·가장자리·음수 좌표 보조 모니터)는 저장값을 `legacy: false`로 바꿔 그대로 통과.
  - `window-state-title-bar.test.ts`: `windowStateFile` 결과에 `version: 2`, 다시 읽으면 `legacy: false`; `version` 없는 파일 → `legacy: true`; `version: "2"`·`version: 1.5` → null.
  - `window-scale-seam.test.ts`: 작업 영역 1920×1040·1536×824·1280×680·1152×672·1024×592(100%·125%·150%·250% 화면 근처)마다 `restoreBounds(null, …)`의 `width`로 `isSmallOffice` → false, `height − TITLE_BAR_HEIGHT ≥ 288`; `isSmallOffice(MIN_SIZE.width)` → true; legacy 480×320 저장값도 복원 뒤 false.
- [ ] **Step 2:** `pnpm --filter @agent-office/desktop test` → 실패 확인.
- [ ] **Step 3: 구현** — `index.ts`는 `screen.getPrimaryDisplay().workArea`만 넘긴다. 이음새 테스트가 옮겨 간 뒤 web `scale.ts`·`scale.test.ts`를 지우고 `fitDeviceScale`이 어디에도 없는지 grep.
- [ ] **Step 4:** desktop·web test·typecheck·lint·build, format, 전체 검사.
- [ ] **Step 5: 커밋** — `feat(desktop): 기본 창 CSS 960×608 — OS 배율 무관, 이전 판의 작은 저장값은 새 기본으로`

---

### Task 5: 가구·벽·모니터 화면·팻말 판

**Files:**
- Create: `apps/web/src/lib/render/world-heights.ts`, `apps/web/src/lib/render/desk-screens.ts`·`desk-screens.test.ts`, `apps/web/src/lib/render3d/office-props.ts`·`office-props.test.ts`, `furniture.ts`·`furniture.test.ts`, `monitor-screens.ts`·`monitor-screens.test.ts`, `signs.ts`
- Modify: `lib/render3d/three-renderer.ts`(에셋이 오면 가구·벽·팻말·화면을 더하고 그림자를 한 번 굽기, `draw`마다 화면 상태)
- Delete: `apps/web/src/lib/render/office-placements.ts`·`office-placements.test.ts`(2D 배치 — `office-props.ts`가 대신)

**Interfaces:**
- Consumes: `OfficeAssets.furniture`·`FurnitureModel`(Task 2), `worldOf`·`CAMERA_DIRECTION`(Task 3), `DESKS`·`ZONE_SIGNS`·`SIGN_SIZE`·`TEAM_OVERFLOW`·`TEAM_OVERFLOW_SIZE`·`ZONE_SLOTS`·`REST_SLOTS`·`DOOR`(`office-layout.ts`), `WAYPOINTS`(`office-paths.ts`).
- Produces:
  - `world-heights.ts`(three 없음 — 렌더러가 모델 크기를 맞추고 오버레이가 투영 기준점을 잡는 같은 값): `SIGN_PLATE_HEIGHT`, `TEAM_PLAQUE_HEIGHT`, `DESK_TOP_HEIGHT`(월드 단위, 시제품 비율로 빌더가 정함). Task 6이 캐릭터 높이를 더한다.
  - `office-props.ts`(three 없음):
    - `export type Facing = "north" | "south" | "east" | "west"`(모델 앞면이 보는 쪽, north = −z), `export function facingYaw(f: Facing): number`(앞면 +z 기준: south 0, north π, east π/2, west −π/2), `export function facingNormal(f: Facing): WorldPoint`.
    - `export interface Footprint { readonly width: number; readonly depth: number }`(논리 px, 회전 뒤 x·z 크기), `export interface Prop { readonly model: FurnitureModel; readonly at: Point; readonly facing: Facing; readonly footprint: Footprint; readonly elevation: number; readonly blocks: boolean }` — 렌더러는 모델을 `footprint` 상자 안에 **균등 배율로** 맞춰(긴 쪽 기준) `at` 가운데·`elevation`(월드) 높이에 놓는다. `blocks: false` = 깔개·자기 자리 의자·소파(앉는 칸)·책상 위 물건.
    - `export const SEATED_FACING: Facing = "west"`, `export const PROPS: readonly Prop[]`, `export const SIGN_FOOTPRINTS: readonly { at: Point; footprint: Footprint }[]`(구역 팻말 4 — `ZONE_SIGNS`·`SIGN_SIZE`에서).
    - **책상 방향(정한 것)**: 앉은 사람은 서쪽(−x)을 본다 — 책상·모니터·키보드는 자리의 서쪽, 모니터 화면은 동쪽(+x)을 본다. 카메라가 (+x, +z) 위에서 보므로 화면 앞면이 늘 보이고, 손이 모니터에 가리지 않으며, 자리로 들어오는 세로 길(`seat.x` 선)을 책상이 막지 않는다. 초기값: 의자 = `seat`, 책상 가운데 = `seat + (−14, 0)`·발자국 16 × 28, 모니터 = `seat + (−18, 0)`, 키보드 = `seat + (−9, 0)`(아래 테스트가 통과하는 안에서 빌더가 조정).
    - 나머지 배치: 북쪽 벽(z = 0, 남쪽을 봄)·서쪽 벽(x = 0, 동쪽을 봄)을 타일마다 벽 조각으로, 창문 조각은 4단계 창 자리(x 100·154·236·284 근처), 문 조각은 `DOOR.x`가 든 타일; 자료실 책장(북서, `ZONE_SLOTS.library` 북쪽), 파쇄기(서쪽, `shredder` 칸 서쪽), 우편함(북쪽 벽, `mailbox` 칸 북쪽), 회의 탁자·의자 4(`meeting` 칸 사이), 소파(`REST_SLOTS` 소파 칸이 앉는 면, 남쪽을 봄)·카운터·커피 머신(카운터 칸 남쪽 — 쉼 줄 y 190을 막지 않게), 깔개(구역마다 하나, `blocks: false`), 화분·시계·게시판·화이트보드. 모델이 없는 물건은 가장 가까운 Kenney 모델을 쓰거나 이 Task의 코드 도형(`signs.ts`처럼).
  - `MonitorScreen` 타입은 이 Task에서는 아직 `sprites/office-sprites.ts`에서 가져온다(Task 6이 `frame-kinds.ts`로 옮김).
  - `desk-screens.ts`: `export function deskScreens(frames: readonly CharacterFrame[]): readonly MonitorScreen[]`(길이 `DESKS.length`) — 책상마다 `deskId`가 그 책상이고 `monitor !== null`인 첫 프레임의 화면, 없거나 모르는 값이면 `"off"`(지운 `scene-plan.ts`의 `screenOf` 규칙 그대로).
  - `monitor-screens.ts`: `export const MONITOR_COLORS: Readonly<Record<MonitorScreen, string>>`(off 어두운 남색, on 틸, text 밝은 틸, progress 파랑, check `#4e7447`, alert `#ffd23f`, error `#c2413a`), `export function createMonitorScreens(): { readonly group: Group; set(screens: readonly MonitorScreen[]): void; dispose(): void }` — 책상마다 모니터 화면 앞 평면 하나(모델 화면 면에 맞춘 위치는 빌더), 상태마다 `MeshBasicMaterial`(toneMapped false) 하나를 공유, **바뀐 책상만** material 교체.
  - `furniture.ts`: `export function buildFurniture(models: ReadonlyMap<FurnitureModel, Object3D>, props: readonly Prop[]): { readonly group: Group; dispose(): void }` — 두 번 이상 쓰는 모델은 하위 Mesh마다 `InstancedMesh`(인스턴스 행렬 = 위치·회전·맞춤 배율), 한 번만 쓰는 모델은 재질별로 `mergeGeometries`(`three/addons/utils/BufferGeometryUtils.js` — 속성이 안 맞으면 그 조각만 복제로), 모델이 없는 prop은 건너뜀. 모두 castShadow·receiveShadow.
  - `signs.ts`: `export function buildSigns(): Group` — 구역 팻말 판 4(나무 기둥 + 크림 판, `SIGN_FOOTPRINTS` 자리, 높이 `SIGN_PLATE_HEIGHT`, 카메라 쪽으로 돌림)와 `+N팀` 판(북쪽 벽 `TEAM_OVERFLOW` 자리, `TEAM_PLAQUE_HEIGHT`). 코드 도형(새 에셋 아님). 글자는 DOM(Task 7).
  - 그림자: 방·가구·팻말을 더한 뒤 `shadowMap.autoUpdate = false`, `needsUpdate = true` 한 번(에셋이 늦게 오면 그때 한 번 더). 매 프레임 그림자 맵 갱신 없음.

- [ ] **Step 1: 실패하는 테스트**
  - `office-props.test.ts`: 모든 prop·`SIGN_FOOTPRINTS`의 발자국이 480×288 안; 책상마다 의자(`at` = `seat`)·책상·모니터(`facing` "east")·키보드가 하나씩(각 24); `facingNormal("east")`와 `CAMERA_DIRECTION`의 내적 > 0(화면 앞면이 카메라 쪽); `blocks`인 prop과 팻말의 발자국(1px 줄여서)이 `WAYPOINTS`의 어느 간선 선분과도 안 만나고 `DOOR`·구역 칸·쉼 칸을 안 덮음; 바닥에 놓인(`elevation` 0) `blocks` 발자국끼리·팻말과 안 겹침; 북쪽 벽 조각이 x 0~480을 빈틈없이 덮고 문 조각이 `DOOR.x`를 품음.
  - `desk-screens.test.ts`: 빈 프레임 → 24개 모두 `"off"`; `deskId` 3·`monitor` `"alert"` → [3]만 `"alert"`; `monitor` null → `"off"`; `deskId` 99는 무시; 모르는 화면 값 → `"off"`.
  - `furniture.test.ts`(가짜 모델 = Box 조각 1~2개인 `Group`): 책상 24개 → 그 모델 조각마다 `InstancedMesh` 하나·`count` 24, 첫 인스턴스 행렬의 x·z = `worldOf(prop.at)`; 한 번씩 쓰는 모델 3개(같은 재질) → 합친 Mesh 1개; Map에 없는 모델의 prop → 건너뛰고 던지지 않음(Review Focus 1); `dispose` 뒤 geometry `dispose`가 불림.
  - `monitor-screens.test.ts`: `MONITOR_COLORS` 7색이 서로 다름·alert/error/check가 상태색 값; 같은 배열로 `set` 두 번 → 두 번째는 material 교체 0; [3] `"alert"` → 3번 화면 material 색이 alert.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A(`?demo=all`: 책상 24·화면 상태색이 카메라에서 보임·벽·창·문·회의실·휴게·팻말 판, 가구가 길을 막지 않음) + B.
- [ ] **Step 5: 커밋** — `feat(web): 3D 가구 — 4단계 배치를 모델로, 반복 가구 인스턴싱·그림자 한 번 굽기, 모니터 화면 상태색`

---

### Task 6: 캐릭터 — 외형·자세→클립·앉기 높이·방향·발밑 그림자

**Files:**
- Create: `apps/web/src/lib/render/frame-kinds.ts`, `apps/web/src/lib/render3d/look.ts`·`look.test.ts`, `clip-table.ts`·`clip-table.test.ts`, `character-view.ts`·`character-view.test.ts`, `character-pool.ts`·`character-pool.test.ts`
- Modify: `lib/render/character-look.ts`·`character-look.test.ts`, `character-core.ts`, `director.ts`, `director-frame.ts`, `pose-for.ts`, `movement.ts`, `role.ts`, `demo-teams.test.ts`와 `Pose`·`Icon`·`RoleIcon`·`MonitorScreen`을 `sprites/`에서 가져오던 모든 파일(import만 `frame-kinds.ts`로), 프레임 번호를 단언하던 테스트, `world-heights.ts`(캐릭터 높이), `office-renderer.ts`(`draw`), `three-renderer.ts`, `features/office/office-scene.ts`·`office-scene-test-kit.ts`

**Interfaces:**
- Consumes: `OfficeAssets.characters`·`clips`, `CHARACTER_LOOKS`·`CHARACTER_CLIPS`(Task 2), `worldOf`(Task 3), `SEATED_FACING`·`facingYaw`(Task 5).
- Produces:
  - `frame-kinds.ts`(three 없음): `SitPose`·`StandPose`·`WalkPose`·`RestPose`·`Pose`·`Icon`·`RoleIcon`·`MonitorScreen` — **지금 `sprites/` 안 유니온과 같은 이름 그대로**(19 자세, 아이콘 6, 역할 8, 화면 7). `export const POSES: readonly Pose[]`, `export function isSeatedPose(pose: Pose): boolean`(`sit-*`·`sofa-rest`). `sprites/` 안 타입 정의는 손대지 않는다(같은 글자 유니온이라 호환, Task 8에서 폴더째 지움).
  - `character-look.ts`: `export function lookSeed(key: string): number` — 지금 `hash` 그대로(0 ~ 2³²−1). `lookFor`·`CharacterLook`(팔레트)은 지운다. `Character.look`·`CharacterFrame.look`은 `number`.
  - `CharacterFrame`에서 `frame`(스프라이트 프레임 번호)과 `frameNumber`를 지운다 — 3D는 믹서가 시간을 가진다. `iconLift`는 남긴다(Task 7이 DOM 아이콘에 씀).
  - `world-heights.ts`에 더함: `CHARACTER_HEIGHT`(모델을 이 높이로 맞춤), `DESK_SEAT_HEIGHT`·`SOFA_SEAT_HEIGHT`(앉은 자세의 몸통 기준 y — 시제품의 "발 뜸"을 고치는 값), `HEAD_HEIGHT_STANDING`·`HEAD_HEIGHT_SEATED`(머리 위 점 y, Task 7 투영).
  - `look.ts`: `export function pickLook<T>(seed: number, looks: readonly T[]): T | null` — `looks[seed % looks.length]`, 빈 배열이면 null.
  - `clip-table.ts`(three 없음): `export interface ClipChoice { readonly clip: string; readonly loop: boolean }`, `export const POSE_CLIPS: Readonly<Record<Pose, readonly ClipChoice[]>>`(선호 순 — `CHARACTER_CLIPS` 이름으로, 표는 빌더가 고른 에셋에 맞춰 채우고 "가장 가까운 것"을 고른 줄은 근거를 주석으로), `export function resolveClip(pose: Pose, available: ReadonlySet<string>): ClipChoice | null` — 그 자세 목록 중 첫 있는 것 → 없으면 앉은 자세는 앉은 대기 클립 후보 → 대기 클립 후보 → 다 없으면 null(바인드 포즈). `export function poseYaw(pose: Pose, at: Point): number` — `sit-*` → `facingYaw(SEATED_FACING)`, `sofa-rest` → 남쪽, `stand-shelf`·`stand-window`·`stand-mail` → 북쪽, `stand-shred` → 서쪽, `stand-gesture` → `at.y < 90`이면 남쪽(회의 탁자 뒤 칸) 아니면 북쪽, `walk-left/right/up/down` → 서/동/북/남, `stand` → 카메라 쪽(남동, π/4). `export function rootHeight(pose: Pose): number` — 책상 앉기 `DESK_SEAT_HEIGHT`, `sofa-rest` `SOFA_SEAT_HEIGHT`, 그 밖 0. 모델 앞면 방향이 +z가 아니면 `MODEL_YAW_OFFSET` 상수 하나로 보정.
  - `character-view.ts`: `export interface CharacterView { readonly object: Object3D; apply(frame: CharacterFrame, dt: number): void; dispose(): void }`, `export function createCharacterView(source: { readonly model: Object3D; readonly recolor: Readonly<Record<string, string>> } | null, clips: readonly AnimationClip[], options: { readonly reducedMotion: boolean; readonly seed: number }): CharacterView` — 모델은 `SkeletonUtils.clone` 뒤 높이를 `CHARACTER_HEIGHT`로, recolor 재질은 복제해 칠함. `source`가 null이면 캡슐(`CapsuleGeometry`, seed로 색) 대체. `apply`: x·z = `worldOf(frame)`, y는 `rootHeight`로 초당 6 보간, 방향은 `poseYaw`로 최단 각 초당 10 보간, 자세가 바뀌면 `resolveClip` → 0.25초 crossFade(한 번 하는 클립은 끝에서 멈춤). `reducedMotion`이면 믹서 시간을 흘리지 않는다(자세는 보이고 움직임 없음). 발밑 블롭 그림자(공유 방사형 `CanvasTexture` 원판, `depthWrite: false`, y 0.01), 캐릭터는 그림자를 드리우지 않는다(그림자 맵 갱신 없음). 모르는 자세·클립에 던지지 않는다.
  - `character-pool.ts`: `export interface CharacterPool { sync(frames: readonly CharacterFrame[], dt: number): void; readonly size: number; dispose(): void }`, `export function createCharacterPool(parent: Object3D, make: (frame: CharacterFrame) => CharacterView): CharacterPool` — `visible`인 프레임만 key별 view를 두고(없으면 `make`), 없어지거나 안 보이게 된 key는 parent에서 빼고 dispose, 매 `sync`에 `apply(frame, dt)`.
  - `OfficeRenderer.draw(frames: readonly CharacterFrame[], now: number): void` — three 렌더러는 dt = clamp(now − 지난 now, 0, 250) / 1000. **에셋 로딩이 끝나기 전에는 캐릭터를 만들지 않는다**(끝난 뒤 — 실패 포함 — 부터 `sync`, 실패한 모델은 캡슐). `office-scene.ts`는 `renderer.draw(frames, options.now())`.

- [ ] **Step 1: 실패하는 테스트**
  - `look.test.ts`: 같은 key 두 번 → 같은 `lookSeed`·같은 `pickLook(…, CHARACTER_LOOKS)` 항목; key `s1:main`~`s24:main` 24개 → 서로 다른 외형 8가지 이상; 빈 배열 → null. (Review Focus 4)
  - `clip-table.test.ts`: `new Set(CHARACTER_CLIPS)`로 `POSES` 모두 null이 아님; 대기 클립 하나만 있는 집합 → 모든 자세가 그 클립; 앉은 대기 + 대기만 → `sit-type`은 앉은 대기; 빈 집합 → null; `poseYaw("sit-type", DESKS[0].seat)` = `facingYaw("west")`, `poseYaw("walk-up", …)` = π, `poseYaw("stand-gesture", {x: 404, y: 72})` = 0, `{x: 404, y: 108}` = π; `rootHeight("sit-type")` = `DESK_SEAT_HEIGHT`, `rootHeight("sofa-rest")` = `SOFA_SEAT_HEIGHT`, `rootHeight("stand")` = 0. (Review Focus 5)
  - `character-view.test.ts`(three 객체만, WebGL 없음): `source` null → 캡슐 Mesh가 있고 어떤 자세로 `apply`해도 던지지 않음, x·z = `worldOf`; 클립이 하나도 없는 모델 → `apply`가 던지지 않음; 앉은 자세로 `apply(frame, 1)`을 몇 번 → y ≈ `DESK_SEAT_HEIGHT`; 모르는 자세 글(타입 단언) → 던지지 않음. (Review Focus 1·5)
  - `character-pool.test.ts`(가짜 `make`가 만든 수를 셈): 보이는 24 + 숨은 40 → `size` 24·`make` 24번; 같은 프레임 다시 → `make` 그대로 24·`apply` 48번; key 하나가 빠짐 → dispose 1·`size` 23; `visible`이 false가 됨 → 빠짐; parent 자식 수 = `size`. (Review Focus 3)
  - `character-look.test.ts`·director 테스트: `look`이 `lookSeed(key)`; `frame` 필드 단언은 지움.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현** — 타입 옮기기(import만)부터 하고 테스트가 그대로 도는지 본 뒤 나머지.
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — `?demo=all`: 앉은 캐릭터 발이 뜨지 않고 화면을 봄, 타이핑 손이 모니터에 안 가림, 기다림 손 들기·막힘 고개 젓기/낙담·끝남 엄지척·소파 쉼, 외형이 서로 다름; `?demo=cycle` 몇 초 — 걷는 방향, 클립 전환이 튀지 않음. + B.
- [ ] **Step 5: 커밋** — `feat(web): 3D 캐릭터 — 사람 모델·key마다 같은 외형, 자세→클립 표, 앉기 높이·방향, 발밑 그림자`
- 보고서에: 최종 `POSE_CLIPS` 표(자세 → 클립·반복, 가장 가까운 것을 고른 줄의 근거).

---

### Task 7: 말풍선·이름표·팻말을 3D 투영 위치로, DOM 아이콘

**Files:**
- Create: `apps/web/src/lib/render/overlay-points.ts`·`overlay-points.test.ts`, `icon-art.ts`(250줄을 넘으면 머리·역할 두 파일), `overlay-icon.ts`, `overlay-3d.test.ts`
- Modify: `overlay.ts`, `overlay-bubble.ts`, `overlay-signs.ts`, `overlay-tag.ts`(아이콘 칸 `Entry`에 더함), `overlay.module.css`(아이콘·역할 칸), `overlay.test.ts`·`overlay-bubbles.test.ts`·`overlay-label.test.ts`·`overlay-signs.test.ts`, `features/office/office-scene.ts`(임시 배율 대신 fit), office-scene 테스트

**Interfaces:**
- Consumes: `ViewFit`·`worldOf`(Task 3), `world-heights.ts`(Task 5·6), `isSeatedPose`·`Icon`·`RoleIcon`(Task 6).
- Produces:
  - `overlay-points.ts`(모두 정수 CSS px로 반올림 — 가만히 있는 캐릭터는 DOM 쓰기 0): `headPoint(f: CharacterFrame, fit: ViewFit): ScreenPoint`(높이 `isSeatedPose(f.pose) ? HEAD_HEIGHT_SEATED : HEAD_HEIGHT_STANDING`), `footPoint(f, fit)`(높이 0), `signPoint(zone: number, fit): ScreenPoint | null`(팻말 판 글 시작점, `SIGN_PLATE_HEIGHT`), `zoneOverflowPoint(zone, fit): ScreenPoint | null`(`ZONE_OVERFLOWS` 칸 가운데, 같은 높이), `teamOverflowPoint(fit): ScreenPoint`(`TEAM_OVERFLOW` 판 가운데, 벽 z 0, `TEAM_PLAQUE_HEIGHT`). 모르는 zone → null.
  - `Overlay.update(frames: readonly CharacterFrame[], fit: ViewFit): void`, `SignOverlay.update(board: OfficeBoard, fit: ViewFit): void` — 배율 인자는 없앤다.
    - 아이콘 크기: 그림 1칸 = `ICON_CSS_PIXEL` 2 CSS px(작은 창도 같음 — 놓치면 안 되는 표시라 줄이지 않음).
    - 말풍선: x = `headPoint.x`, 아래끝 = `headPoint.y − ICON_ROOM_PX`(= 11 × 2 + 4 = 26, 머리 위 아이콘 높이 + 틈) − 기다림이면 `ALERT_ROOM_PX`(8, 아이콘이 튀어도 꼬리가 안 닿게) 더. 작은 창 = `fit.small`(기다림·막힘만), 최대 폭 = `fit.small ? min(192, fit.cssWidth × 0.3) : 192`, `layoutBubbles`의 `officeWidth` = `fit.cssWidth`(배치 규칙·순위는 그대로). z-index = 기다림 `WAITING_Z`, 그 밖 `String(f.x + f.y)`(카메라에 가까울수록 위 — 최대 768 < 1000).
    - 이름표: 왼쪽 위 = `footPoint` + (−2 × `fit.logicalScale`, 틈), 최대 폭 `LABEL_MAX_LOGICAL × fit.logicalScale`, 글자는 `fit.small`이면 숨김. 역할 아이콘 칸(`data-part="role"`)은 이름표 왼쪽, 작은 창에서도 보임(4단계 규칙).
    - 머리 위 아이콘 칸(`data-part="icon"`): `f.icon`이 있으면 `headPoint` 가운데에서 `f.iconLift × fit.logicalScale` 위, 없으면 숨김. 기다림 노랑·막힘 빨강·끝남 초록은 그림의 색 그대로.
    - 팻말·`+N`·`+N팀`: 위 점들을 기준점으로, 글·클래스·숨김·`waiting` 규칙은 그대로. 팻말 글자 큰 클래스는 `!fit.small`일 때, 최대 폭 `SIGN_TEXT_WIDTH × fit.logicalScale`(3D 판의 글 칸 폭과 맞춤).
  - `icon-art.ts`: `export interface IconArt { readonly rows: readonly string[]; readonly colors: Readonly<Record<string, string>> }`, `export const HEAD_ICON_ART: Readonly<Record<Icon, IconArt>>`, `export const ROLE_ICON_ART: Readonly<Record<RoleIcon, IconArt>>` — `sprites/character/icons.ts`·`role-icons.ts`의 줄 배열을 **그대로 옮긴다**(새 그림 아님), 글자 → 색은 `palette.ts`에서 그 그림들이 쓰는 글자만 hex로.
  - `overlay-icon.ts`: `export function iconSvg(doc: Document, art: IconArt, cssPixel: number): SVGSVGElement` — 같은 색이 가로로 이어진 칸을 `rect` 하나로(제목 띠 `iconRuns`와 같은 방식), `shape-rendering="crispEdges"`, `createElementNS`·`setAttribute`만. 종류마다 한 번 만들고 `cloneNode(true)`, 칸의 종류가 바뀔 때만 자식을 바꾼다.

- [ ] **Step 1: 실패하는 테스트**(기대값은 숫자 대신 `fitView(…)`·`overlay-points` 함수로 계산)
  - `overlay-points.test.ts`: `fitView(960, 576)`에서 같은 자리 `headPoint.y < footPoint.y`; 같은 x·y에서 앉은 자세의 머리가 선 자세보다 아래(y 큼); 결과가 모두 정수; 구역 4개의 `signPoint`가 서로 다르고 캔버스 안; `signPoint(9, fit)` → null.
  - `overlay-3d.test.ts`: `fitView(960, 576)`의 working 프레임 → 말풍선 보임, 꼬리 transform에 `${headPoint.x}px`, 이름표 transform에 `footPoint` 기준 값; `fitView(700, 420)`(작은 창) → working 말풍선 숨김·waiting 보임·이름표 글자 숨김·역할 칸 SVG 보임; `label: "<i>x</i>"` → `textContent` 그대로·자식 요소 없음(S5); waiting 프레임 → 아이콘 칸에 `svg`와 `rect` 자식, `iconLift` 2와 0의 아이콘 transform y 차이 = `round(2 × logicalScale)` 안팎 1px; z-index — waiting `"1000"`, 그 밖 `String(f.x + f.y)`; **같은 프레임·fit으로 두 번** update → MutationObserver(subtree·attributes·childList·characterData) 기록 0, 보이는 24 + 숨은 40 프레임에서도 0(Review Focus 3); 한 캐릭터만 x + 16 → 기록의 대상이 모두 그 key의 칸.
  - `overlay-signs.test.ts`: 기존 단언을 fit 기준으로 — 팻말 transform이 `signPoint(0, fit)`, `+N팀`이 `teamOverflowPoint(fit)`, 작은 fit에서도 팻말·`+N`·`+N팀` 보임(글자만 작은 클래스).
  - `overlay.test.ts`·`overlay-bubbles.test.ts`·`overlay-label.test.ts`: `scale` 인자 → fit, 작은 창 판정은 `fit.small`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현** — `overlay-bubble.ts`는 `CHARACTER_FOOT`·`BUBBLE_GAP` 대신 `headPoint`. `office-scene.ts`의 임시 `scale`을 지우고 fit을 그대로 넘긴다.
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — 말풍선·이름표·아이콘이 캐릭터 머리·발에 붙어 다니고, 이웃 말풍선이 안 겹치고, 팻말 글이 3D 판 안에 들고, `+N팀`이 벽 판 위; 960×608에서 이름표·일하는 중 말풍선 보임, 480×320에서 작은 창 규칙. 겹침이 남으면(4단계처럼 위 구역 팻말이 아래 구역 머리 띠와) 팻말 글 z-index 규칙을 그대로 두고 3D 판 자리를 옮긴다. + B.
- [ ] **Step 5: 커밋** — `feat(web): 말풍선·이름표·팻말을 3D 투영 위치로 — 작은 창은 폭 720 미만, 머리 위·역할 아이콘은 DOM SVG`

---

### Task 8: 픽셀아트 경로 정리·데모 장면 확인

**Files:**
- Delete: `apps/web/src/lib/render/sprites/**`(폴더째 — 2D 전용 테스트 포함)
- Modify: 남은 잔재가 있으면 그 파일(주석의 스프라이트·픽셀 설명 포함 — `office-layout.ts` 머리말 등)

- [ ] **Step 1:** `apps/web/src`에서 `sprites/`·`pixi`·`fitDeviceScale`·`CHARACTER_FOOT`·`POSE_FRAMES`·`BASE_PALETTE`·`characterFrameKey` grep → 0건이 되게 정리하고 `sprites/`를 지운다.
- [ ] **Step 2: 고아 검사** — scratchpad 일회용 Node 스크립트: `apps/web/src`의 `.ts`·`.tsx`(테스트·`main.tsx`·`env.d.ts` 제외) 중 다른 어떤 파일에서도(정적·동적 import 모두) 불리지 않는 파일 목록 → 비어 있어야 한다. `apps/web/package.json`에 `pixi.js`가 없고 `pnpm why pixi.js`가 비어 있음.
- [ ] **Step 3:** web·desktop test·typecheck·lint·build, format, 전체 검사. 빌드 결과의 three 청크 크기를 적는다.
- [ ] **Step 4: 데모 장면 확인(★② 자료)** — 화면 확인 A 전체: `?demo=all`을 브라우저 모드와 앱 모드 4 viewport로, `?demo=cycle`은 2단계 방식(이전 틱과 바뀐 상태를 감지해 찍기)으로 4단계 대본의 장면(index 4·6·9·12 끝 — 숨었던 서브가 보임, `team-c` 리드 소파, 팻말이 `team-e`로, `team-d` 리드 자리로). 설계 §6.1 — 구역 넷·`+1`·`!+2팀`·소파 쉼·자리 바꾸기가 3D로 보이는지, 1920×420에서도 여백은 배경색뿐인지. + B.
- [ ] **Step 5: 커밋** — `refactor(web): 픽셀아트 렌더 경로 정리 — 스프라이트 폴더 제거, 고아 없음`

---

### Task 9: 설치판 확인·측정 (컨트롤러)

- [ ] **Step 1:** 브랜치 끝에서 `pnpm format:check && pnpm turbo run typecheck lint test build --force` 3회 연속 통과.
- [ ] **Step 2: 설치판(B')** — 새 설치 파일로 교체·실행.
- [ ] **Step 3: 완료 기준(설계 §6)** — 설치된 hook 그대로, 실제 Claude Code 세션으로:
  1. 데모 장면은 Task 8 자료로 대신(설치판은 데모 없음).
  2. 이 저장소 `.claude/worktrees/` 세션 둘 → 같은 구역(팻말 `agent-office`, 먼저 온 쪽이 머리 자리), 그 세션의 서브에이전트 → 같은 구역에 맞는 역할 이름표, 다른 폴더 세션 → 다른 구역.
  3. 이 PC(250%)에서 기본 창: 4단계가 저장한 작은 창 값이 새 기본(CSS 960×608)으로 열리는지, 이름표·일하는 중 말풍선이 보이는지(작은 창 규칙에 안 걸림). 창을 늘리고 최대화해도 남는 곳은 배경색뿐(레터박스 띠 없음) — shot4로 기본·최대화 두 장.
  4. 측정: 창이 보일 때 30초·숨겼을 때 30초 각각 `Get-Counter`로 앱 프로세스들의 `\Process(*)\% Processor Time`(논리 코어 수로 나눔)과 `\GPU Engine(*engtype_3D)\Utilization Percentage`(앱 pid 것만 합) 평균 — 3단계 기록(창 보이는 채 CPU 약 1%)과 표로. 숨기면 GPU 3D가 0 근처로 떨어지는지(그리기 멈춤). 창이 보일 때 CPU 평균 5% 또는 GPU 3D 20%를 넘으면 "실패 후보"로 ★②에 따로 올린다.
  5. 바깥 요청 0: 앱 프로세스들의 `Get-NetTCPConnection -OwningProcess <pid>` 원격 주소가 모두 127.0.0.1.
  - 화면 캡처가 막히면 3단계처럼 사용자 눈으로 확인받는다.
- [ ] **Step 4:** 확인용 세션 정리, 포트 확인. 새 설치판은 그대로 둔다(★②에서 되돌리라 하면 Task 1의 되돌릴 설치 파일로).

---

## 마무리

Task마다 `reviewer`(항상) + `security`(Task 1 — 새 의존성·렌더러 경계, Task 2 — 새 에셋·에셋 로딩·CSP 안에서 읽기·Vite 인라인, Task 4 — 저장된 창 설정 복원, Task 7 — 말풍선·이름표·팻말·아이콘 DOM) → 최종 전체 리뷰(가장 성능 좋은 모델) → impeccable로 Task 8·9 스크린숏 점검(시제품 수준 이상인지, 겹침·가독성) → ★② 한 번(스크린숏·측정표·리뷰 요약·정한 것) → 머지(브랜치와 순서 절) → worktree·브랜치 삭제 → `docs-writer`(사용자 확인 뒤):
- 로드맵: 5단계 "3D 사무실"을 끼우고 완료로, 기존 5단계 "다듬기"는 6단계로.
- PRD: "픽셀아트" 문구 → 3D 저폴리 디오라마(사람 캐릭터·창에 꽉 참).
- CLAUDE.md 첫 줄 "픽셀아트 사무실" → "3D 사무실", 문서 지도의 "픽셀아트 에셋 출처" → "에셋 출처".
- 프론트엔드 규칙: PixiJS·픽셀아트 렌더링 절 → three.js(`lib/render3d/` 경계·동적 import·30fps·그림자 굽기·픽셀 비율 상한 2·CSP 안에서 에셋 읽기), `view-fit`(꽉 차게·작은 창 = 폭 720 미만), 투영 기준점 오버레이, DOM 아이콘, 자세→클립 표.
- 에셋 대장: Task 2 줄을 실제와 맞추고 은퇴 표기·아이콘 경로(`icon-art.ts`) 확인.
- 테스트 전략: 5단계(투영·맞춤 순수 테스트, three 객체 테스트는 WebGL 없이, CSP 확인 절차 B).
- 보안 규칙: S5 대상에 DOM 아이콘 SVG(createElementNS만), S7에 에셋은 같은 출처 파일만·`data:`/`blob:` 금지·Vite 인라인 끔, 새 의존성 점검 기록(three — `SKILL.md` 없음).
- 3단계 설계 기록의 기본 창 크기(기기 픽셀 → CSS) 정정.
