# 5단계 디자인 수정 구현 계획 (Task 10~17)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** impeccable 점검(휴리스틱 14/32, 시제품보다 "조금 못하다")의 지적을 모두 다룬다 — 팻말 글을 3D 판 텍스처로(말풍선을 덮지 않게, 판 폭 전체·가운데 줄임), 막힘 말풍선 빨간 칠·사람 말, 구역마다 색약 안전 강조색, 같은 구역 두 리드 구분, 제목 띠·창 제목 모아 보기, 작은 창을 방 크기로, 글자 11px 하한, 최대화 GPU 줄이기.

**Architecture:** 5단계 구조 그대로. 팻말 글은 DOM 오버레이(`overlay-signs.ts`)를 지우고 렌더러(`lib/render3d/sign-boards.ts`)가 판 앞면 `CanvasTexture`에 그린다 — 장면이 매 틱 `renderer.setBoard(director.board())`를 부르고 렌더러는 값이 바뀔 때만 다시 그린다. 그리기 순수 함수(`sign-face.ts`·`middle-ellipsis.ts`)는 three를 모르고 가짜 2D 컨텍스트로 테스트한다. 팀 색은 구역 번호에 붙는 순수 표(`team-colors.ts`)를 렌더러(깔개·판 테두리)와 오버레이(이름표 띠)가 같이 쓴다. 모아 보기는 React(제목 띠·`document.title`)가 스토어 행 수 + 장면이 알려 주는 숨은 팀 수로 만든다.

**Tech Stack:** 5단계 그대로(Node 24 · TypeScript 6 strict · React 19 + Vite 8 + three r187 · Electron 45 · Vitest). 새 의존성 없음.

**Spec:** [docs/superpowers/specs/2026-11-16-stage-5-design-fixes.md](../specs/2026-11-16-stage-5-design-fixes.md)(이 계획의 근거 — 결정·값·완료 기준) + [5단계 설계](../specs/2026-11-15-stage-5-3d-office-design.md). 실행자는 이 계획과 두 설계를 함께 읽는다.

## Global Constraints

[5단계 계획의 Global Constraints](./2026-11-15-stage-5-3d-office.md#global-constraints)와 **화면 확인(공통 절차) A·B·B'**를 그대로 따른다. 바뀌거나 더해지는 것만 적는다.

- 영향: **web**(Task 10~16) + **desktop 테스트 한 파일**(Task 10 `window-scale-seam.test.ts`). server·shared·hooks는 바꾸지 않는다(이벤트 계약·hook 그대로).
- 🔴 새로 승인할 것 없음 — 새 의존성·새 에셋(글꼴·그림·소리) 없음. 글꼴은 시스템 글꼴 이름만, 깔개·판은 코드 도형, 색은 값. **main 머지**만 ★② 뒤. 결정 중 🔴 영역(새 의존성·새 에셋·바깥 요청·서버 주소·hook)을 건드려야 할 것 같으면 그 Task를 멈추고 BLOCKED로 보고한다.
- 바뀌는 값:
  - **작은 창** = `fitView(w, h).pxPerUnit < SMALL_PX_PER_UNIT`(= `720 / (2 × 방 상자 투영 반폭)` ≈ 19.9) — "사무실 CSS 폭 < 720"을 대신한다(Task 10). 작은 창 말풍선 최대 폭 `min(192, 사무실 CSS 폭 × 0.3)`은 그대로.
  - **픽셀 비율** = `renderPixelRatio(w, h, dpr)` = `max(min(dpr, 2, √(MAX_RENDER_PIXELS / (w × h))), min(dpr, 2, 1))`, `MAX_RENDER_PIXELS = 960 × 576 × 4` — "`min(devicePixelRatio, 2)`"를 대신한다(Task 16).
  - **팻말** = 판 96 × 10 논리 px(구역 원점 + (8, 71)), 판 높이 0.9·가운데 0.72·테두리 0.04 월드. `ZONE_OVERFLOWS`·`ZONE_OVERFLOW_SIZE`는 지운다(`+N`은 판 칩). `+N팀` 판 `TEAM_OVERFLOW` (301, 10)·28 × 14(Task 12).
  - **팀 강조색**(구역 번호 순): `#33bbee`·`#aa4499`·`#332288`·`#bbbbbb`, 깔개 `#79cee8`·`#c681b0`·`#796aa5`·`#d1cec7`(Task 11).
  - **막힘 말풍선** 바탕 `#c2413a`·글 `#fbf6ea`·진갈 2px 테두리·굵게, z-index `FAILED_Z` 999(Task 13). 상태색(노랑·빨강·초록) 값은 그대로.
  - **글자**: DOM 글 하한 11px(이름표 11/14, 다시 연결 중 11). 오버레이·팻말 텍스처 글꼴 `"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`(`OVERLAY_FONT_FAMILY` 한 곳).
- S5 더함: 팻말·`+N`·`+N팀` 글은 **캔버스 `fillText`만**(HTML 해석 없음). 제목 띠 칩은 React 텍스트 자식만. 캔버스 텍스처는 URL을 만들지 않는다(`toDataURL`·`toBlob`·`createObjectURL` 금지 — CSP·S7).
- 텍스처·그림자: 팻말 텍스처는 **키가 바뀔 때만** 다시 그린다(매 프레임 캔버스 작업 0). 판이 보이고 숨을 때만 `shadowMap.needsUpdate = true` 한 번.
- 250줄: 지금 꽉 찬 파일 — `office-props.ts` 250, `office-scene.test.ts` 250, `overlay-3d.test.ts` 250, `team-seating.ts` 249, `director.test.ts` 248, `character-view.ts` 226, `director.ts` 224. **이 파일들에 테스트·코드를 더하지 않는다**(새 테스트는 새 파일). 각 Task의 Files가 그렇게 나눴다.
- 화면 확인 파일 이름: scratchpad `stage-5/task-<N>-<장면>.png`(N = 10~17). 팻말 확대는 `run-code`로 `page.screenshot({ clip })` — 960×608 앱 모드에서 구역 판 넷이 든 영역.
- 리뷰: Task마다 `reviewer`(항상), `security`는 Task 12(캔버스 글·텍스처)·13(말풍선 글 바꾸기)·14(이름표 글)·15(제목 띠·창 제목 글).

## 브랜치와 순서

| 브랜치 | Task | 시작점 | 앱 |
|---|---|---|---|
| `stage-5/office-3d`(같은 브랜치에 이어서) | 10~16(차례대로) | 이 계획 커밋 | web(+ Task 10 desktop 테스트) |
| — | 17 | 위 브랜치 끝 | 확인만(컨트롤러) |

근거: 모두 web 한 앱이라 나누지 않는다(병렬 규칙). Task 10이 `isSmallOffice` 시그니처를 바꾸고 desktop 이음새 테스트가 그것을 import하므로 **한 커밋**에 같이 바꾼다(모든 커밋에서 전체 검사 통과). Task 11의 팀 색 표를 Task 12(판 테두리)가, Task 12의 `middleEllipsis`·`OVERLAY_FONT_FAMILY`를 Task 13·14가 쓴다.

머지(★② 뒤): 5단계 계획과 같다 — `git rebase main` → `pnpm format:check && pnpm turbo run typecheck lint test build` → main 폴더에서 `git merge --ff-only stage-5/office-3d` → `git push origin main`.

## Review Focus

1. **팻말 글이 어떤 DOM 위에도 없다** — 오버레이에 `data-part="sign"`·`"zone-overflow"`·`"team-overflow"` 요소가 없고, 기다림 말풍선·"!"이 판 글에 덮이지 않는다. → Task 12 `office-scene-board.test.ts`, 스크린숏.
2. **텍스처를 매 프레임 다시 그리지 않는다**, 판 보임이 바뀔 때만 그림자 다시 굽기. → Task 12 `sign-boards.test.ts`.
3. **S5** — 팻말 이름 `<img src=x>`가 글자 그대로 그려지고, 막힘 문구 바꾸기는 정확히 알려진 모양만(모르는 글·`constructor` 같은 프로토타입 키는 그대로). → Task 12 `sign-face.test.ts`, Task 13 `failure-text.test.ts`.
4. **작은 창 경계가 방 크기에서 정확히 갈림**(폭 720·높은 창이 경계, 1920×388은 작은 창), 데스크톱 기본 창은 어떤 작업 영역에서도 안 걸림. → Task 10.
5. **픽셀 예산에 NaN·0이 없고**, dpr ≥ 1이면 1 밑으로 안 내려감. → Task 16 `pixel-budget.test.ts`.
6. **리드 이름표 바꾸기가 다른 프레임을 새로 만들지 않는다**(바뀐 리드만 새 객체 — 가만히 있는 장면의 DOM 쓰기 0 유지). → Task 14 `lead-label.test.ts`.

---

### Task 10: 작은 창 판단을 방 크기로

**Files:**
- Modify: `apps/web/src/lib/render/view-fit.ts`·`view-fit.test.ts`, `apps/desktop/src/main/window-scale-seam.test.ts`

**Interfaces:**
- Produces(`view-fit.ts`):
  - `export const SMALL_OFFICE_CSS_WIDTH = 720`(그대로 — 기준 폭).
  - `export const SMALL_PX_PER_UNIT: number` = `SMALL_OFFICE_CSS_WIDTH / (2 × EXTENT.x)`(방이 폭에 맞을 때 사무실 폭 720의 배율, 약 19.90). `EXTENT`(지금 모듈 안 상수) 계산 뒤에 둔다.
  - `fitView(w, h).small` = `pxPerUnit < SMALL_PX_PER_UNIT − 1e-9`(경계 부동소수 오차 흡수).
  - `export function isSmallOffice(cssWidth: number, cssHeight: number): boolean` = `fitView(cssWidth, cssHeight).small`(폭 하나짜리 시그니처는 지운다).
- Consumes(desktop 이음새 테스트): `isSmallOffice(width, height − TITLE_BAR_HEIGHT)`.

- [ ] **Step 1: 실패하는 테스트**
  - `view-fit.test.ts`(지금 `isSmallOffice(719)`·`(720)` 줄을 바꿈): `SMALL_PX_PER_UNIT`가 `fitView(720, 10000).pxPerUnit`과 1e-9 안; `isSmallOffice(720, 10000)` false·`(719, 10000)` true; `(1920, 388)` true(아주 넓고 낮은 창 — 1920×420 창); `(1200, 288)` true; `(960, 576)` false; `(960, 560)` false(250% 작업 영역에서 열리는 기본 창); `(3840, 600)` false; `(480, 288)` true; `(NaN, NaN)` true(1×1로 봄); `fitView(w, h).small === isSmallOffice(w, h)`(위 크기 모두).
  - `window-scale-seam.test.ts`: 작업 영역 다섯마다 `isSmallOffice(bounds.width, bounds.height − TITLE_BAR_HEIGHT)` false; legacy 480×320 복원 뒤도 false; `isSmallOffice(MIN_SIZE.width, MIN_SIZE.height − TITLE_BAR_HEIGHT)` true; 새 경우 — 창 1920×420이면 `isSmallOffice(1920, 420 − TITLE_BAR_HEIGHT)` true("넓기만 한 창도 방이 작으면 작은 창"). 머리말 주석의 "web 작은 창 판정" 설명을 방 크기 기준으로.
- [ ] **Step 2:** web·desktop test → 실패 확인.
- [ ] **Step 3: 구현** — `isSmallOffice`를 부르는 곳이 위 둘뿐인지 grep(`overlay-*`는 `fit.small`만 씀). 주석의 "폭 720 미만" 문구를 "폭 720일 때의 방 배율 미만"으로.
- [ ] **Step 4:** web·desktop test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — 1920×420에서 이름표 글·일하는 중 말풍선이 숨고 역할 아이콘·기다림·막힘은 보임, 960×608·1920×1009는 그대로(`task-10-app-1920x420.png` 등 4장).
- [ ] **Step 5: 커밋** — `feat(web): 작은 창 판단을 방 크기로 — 폭 720에서의 방 배율 밑이면 작은 창, 데스크톱 이음새 테스트 함께`

---

### Task 11: 팀 색 — 깔개·이름표 띠

**Files:**
- Create: `apps/web/src/lib/render/team-colors.ts`·`team-colors.test.ts`, `apps/web/src/lib/render3d/zone-rugs.ts`·`zone-rugs.test.ts`, `apps/web/src/lib/render/overlay-css.test.ts`, `apps/web/src/lib/render/overlay-team.test.ts`
- Modify: `lib/render3d/office-props.ts`(`zoneRugs` 지움 — 줄이 준다), `office-props.test.ts`(깔개 수), `lib/render3d/three-renderer.ts`(구역 깔개 더하기·놓기), `lib/render/overlay.ts`(이름표 팀 클래스), `lib/render/overlay.module.css`

**Interfaces:**
- Produces:
  - `team-colors.ts`(three 없음): `export interface TeamColor { readonly accent: string; readonly rug: string }`, `export const TEAM_COLORS: readonly TeamColor[]` = `[{ accent: "#33bbee", rug: "#79cee8" }, { accent: "#aa4499", rug: "#c681b0" }, { accent: "#332288", rug: "#796aa5" }, { accent: "#bbbbbb", rug: "#d1cec7" }]`(길이 `ZONE_COUNT`, 근거는 설계 §2.3 — 주석에 Paul Tol 팔레트·색약 시뮬레이션 최소 ΔE 25.3 한 줄), `export function zoneOfDesk(deskId: number | null): number | null`(= `DESKS[deskId]?.zone ?? null`), `export function teamColorOf(zone: number | null): TeamColor | null`.
  - `zone-rugs.ts`: `export function buildZoneRugs(): { readonly group: Group; dispose(): void }` — 구역마다 얇은 상자 하나(`name` `zone-rug-<z>`), 가운데 = `worldOf({ x: ZONE_ORIGINS[z].x + 52.5, y: ZONE_ORIGINS[z].y + 33 })`(지운 Kenney 구역 깔개 자리 그대로), 크기 124 × 72.6 논리 px(지운 깔개 발자국 = 124 × 124·0.92/1.57), 두께 0.02, 윗면 높이는 지운 깔개 윗면과 같게(빌더가 GLB에서 확인 — 바닥과 겹쳐 깜빡이지 않게 ≥ 0.01). `MeshStandardMaterial({ color: TEAM_COLORS[z].rug, roughness: 0.95 })`, `receiveShadow` true·`castShadow` false. 코드 도형(새 에셋 아님).
  - `three-renderer.ts`: 방과 함께 `buildZoneRugs().group`을 더하고, `destroy`에서 장면에서 뺀 뒤 `dispose`(가구와 같은 순서).
  - `overlay.ts` 이름표: `classOf(LABEL_CLASSES, f.status)`에 `zoneOfDesk(f.deskId)`가 있으면 `team<z>` 클래스(`cls("team0")`~`cls("team3")`)를 더한다. 없으면(책상 없음) 띠는 기본 진갈.
  - `overlay.module.css`: `.label`에 `border-left-width: 3px`, `.team0 { border-left-color: #33bbee; }` ~ `.team3`(`TEAM_COLORS` accent 그대로).
  - `overlay-css.test.ts`(Node `fs`로 `overlay.module.css` 글을 읽음 — `asset-files.test.ts`와 같은 방식): CSS 값과 TS 상수가 같은지 묶는 이음새 테스트. Task 13이 글꼴 줄을 더한다.

- [ ] **Step 1: 실패하는 테스트**
  - `team-colors.test.ts`: 길이 4; accent 넷이 서로 다르고 상태색(`#ffd23f`·`#c2413a`·`#4e7447`)과 다름; rug 넷이 서로 다름; `zoneOfDesk(0)` 0·`(7)` 1·`(23)` 3·`(null)` null·`(99)` null; `teamColorOf(4)`·`(null)` null.
  - `zone-rugs.test.ts`(three 객체만): 이름 `zone-rug-0`~`3`인 Mesh 4개; 각 x·z = 위 가운데의 `worldOf`; `material.color.getHexString()`이 `TEAM_COLORS[z].rug`(앞 `#` 뺀 값); `receiveShadow` true; `dispose` 뒤 geometry·material `dispose`가 불림(spy).
  - `office-props.test.ts`: `PROPS`의 `rug-rectangle`이 회의실·문 앞 2개뿐(구역 깔개는 `zone-rugs`).
  - `overlay-team.test.ts`(jsdom, `fitView(960, 576)`): `deskId` 7 프레임의 이름표 `className`에 `styles.team1`; `deskId` null → `team` 클래스 없음; waiting + `deskId` 0 → waiting 클래스와 `team0`이 함께.
  - `overlay-css.test.ts`: `.team<z>` 규칙마다 `border-left-color: <TEAM_COLORS[z].accent>`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A(`?demo=all` 4 viewport — 구역 깔개 넷이 서로 다른 색, 이름표 왼쪽 띠가 자기 구역 색) + B.
- [ ] **Step 5: 커밋** — `feat(web): 팀 색 — 구역마다 색약 안전 강조색, 깔개·이름표 띠`

---

### Task 12: 팻말 글을 3D 판 텍스처로

**Files:**
- Create: `apps/web/src/lib/render/middle-ellipsis.ts`·`middle-ellipsis.test.ts`, `apps/web/src/lib/render/overlay-font.ts`, `apps/web/src/lib/render3d/sign-face.ts`·`sign-face.test.ts`, `apps/web/src/lib/render3d/sign-boards.ts`·`sign-boards.test.ts`, `apps/web/src/lib/render3d/wall-boards.ts`(지금 `signs.ts`의 `buildWallBoards`를 그대로 옮김), `apps/web/src/features/office/office-scene-board.test.ts`
- Modify: `lib/render/office-layout.ts`·`office-layout.test.ts`, `lib/render/world-heights.ts`, `lib/render3d/signs.ts`, `lib/render3d/office-props.ts`(주석·`SIGN_FOOTPRINTS`는 새 `SIGN_SIZE`로 그대로), `office-props.test.ts`, `lib/render/office-renderer.ts`, `lib/render3d/three-renderer.ts`, `features/office/office-scene.ts`, `office-scene-test-kit.ts`, `lib/render/overlay-points.ts`·`overlay-points.test.ts`, `lib/render/overlay.module.css`, `lib/office/demo-all.ts`
- Delete: `apps/web/src/lib/render/overlay-signs.ts`·`overlay-signs.test.ts`

**Interfaces:**
- Consumes: `TEAM_COLORS`(Task 11), `OfficeBoard`·`ZoneSign`(`team-seating.ts`), `SIGN_FOOTPRINTS`·`WALL_FACE`(`office-props.ts`), `worldOf`(`view-fit.ts`).
- Produces:
  - `middle-ellipsis.ts`(three 없음): `export const ELLIPSIS = "…"`, `export function middleEllipsis(text: string, maxWidth: number, measure: (s: string) => number): string` — `maxWidth`가 NaN·0 이하면 `""`; `measure(text) ≤ maxWidth`면 그대로; 아니면 코드 포인트(`Array.from`, 서로게이트 쌍을 자르지 않음) n개를 남기는 가장 큰 n — 앞 ⌈n/2⌉ + `ELLIPSIS` + 뒤 ⌊n/2⌋가 `maxWidth` 안; n = 1도 안 되면 `ELLIPSIS`.
  - `overlay-font.ts`: `export const OVERLAY_FONT_FAMILY = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif'`(근거 주석: 한국어 Windows `system-ui`의 ₩, 제목 띠와 같은 글꼴 — 설계 §2.7). 이 Task에서는 팻말 텍스처만 쓰고, CSS·말풍선 재기는 Task 13.
  - `office-layout.ts`: `SIGN_SIZE = { width: 96, height: 10 }`(주석: 원점 + 8 ~ + 104, 옛 `+N` 칸 흡수), `TEAM_OVERFLOW = { x: 301, y: 10 }`, `TEAM_OVERFLOW_SIZE = { width: 28, height: 14 }`, `ZONE_OVERFLOWS`·`ZONE_OVERFLOW_SIZE` 지움(쓰는 곳이 없게).
  - `world-heights.ts`: `SIGN_PLATE_HEIGHT` 0.72 그대로(판 가운데), `export const SIGN_PLATE_TALL = 0.9`(판 높이 — 근거: 뒤 줄 앉은 캐릭터는 높이 약 0.52 밑만 가림), `export const SIGN_FRAME = 0.04`(나무·강조색 테두리 두께).
  - `signs.ts`(판 모양만 — 글은 모름): `export const PLATE_DEPTH = 0.08`, `export interface SignMaterials { readonly wood: Material; readonly frame: Material; readonly cream: Material }`, `export function zoneSignShape(width: number, materials: SignMaterials): Group`(기둥·받침 `wood`, 판 테두리 `frame`, 안쪽 크림 판 `cream`, 판 가운데 높이 `SIGN_PLATE_HEIGHT`·높이 `SIGN_PLATE_TALL`), `export function plaqueShape(width: number, height: number, materials: Omit<SignMaterials, "frame">): Group`. `buildSigns`·`buildWallBoards`는 여기서 없어진다(앞은 `sign-boards.ts`, 뒤는 `wall-boards.ts`).
  - `sign-face.ts`(three 없음 — 그리기 순수 함수):
    - `export interface SignContext { font: string; fillStyle: string; textAlign: CanvasTextAlign; textBaseline: CanvasTextBaseline; clearRect(x: number, y: number, w: number, h: number): void; fillRect(x: number, y: number, w: number, h: number): void; fillText(text: string, x: number, y: number): void; measureText(text: string): { readonly width: number } }`(`CanvasRenderingContext2D`가 만족하는 최소 모양 — 테스트는 기록하는 가짜).
    - `export const SIGN_TEXTURE_WIDTH = 1024`, `export function faceSize(width: number, tall: number): { readonly width: number; readonly height: number }` = `{ width: 1024, height: Math.round(1024 × (tall − 2·SIGN_FRAME) / (width − 2·SIGN_FRAME)) }`(월드 판 크기 → 캔버스 px).
    - `export const FACE_COLORS = { plate: "#fbf1dc", ink: "#2b1d1a", chip: "#e6d7b8", waiting: "#ffd23f" } as const`.
    - `export interface ZoneFace { readonly name: string; readonly hidden: number; readonly hiddenWaiting: boolean }`, `export interface PlaqueFace { readonly hiddenTeams: number; readonly waiting: boolean }`, `export function zoneFaceKey(face: ZoneFace | null): string`, `export function plaqueFaceKey(face: PlaqueFace): string`, `export function countText(hidden: number, waiting: boolean, suffix: string): string`(= `${waiting ? "!" : ""}+${hidden}${suffix}` — 지우는 `overlay-signs.ts`에서 옮김).
    - `export function drawZoneFace(ctx: SignContext, size: { width: number; height: number }, face: ZoneFace): void` — 판 색으로 채움 → 여백 `pad = round(0.04 × width)` → `hidden > 0`이면 오른쪽 끝 칩(높이 `round(0.78 × height)`, 안쪽 여백 `round(0.18 × height)`, 바탕 `hiddenWaiting ? waiting : chip`, 글 `countText(hidden, hiddenWaiting, "")`) → 이름은 `600 ${round(0.62 × height)}px ${OVERLAY_FONT_FAMILY}`, 왼쪽 정렬·세로 가운데, 칸 폭 = `width − 2·pad − (칩 폭 + pad/2, 칩 있을 때)`, `middleEllipsis(name, 칸 폭, s => ctx.measureText(s).width)`.
    - `export function drawPlaqueFace(ctx, size, face: PlaqueFace): void` — 바탕 `waiting ? waiting : plate`, 가운데 정렬 `countText(hiddenTeams, waiting, "팀")`, 같은 글꼴 규칙, 넘치면 `middleEllipsis`.
  - `sign-boards.ts`:
    - `export interface SignCanvas { readonly canvas: HTMLCanvasElement; readonly ctx: SignContext }`, `export type MakeSignCanvas = (width: number, height: number) => SignCanvas | null`, `export function domSignCanvas(doc: Document): MakeSignCanvas`(`createElement("canvas")` + `getContext("2d")`, 없으면 null).
    - `export interface SignBoards { readonly group: Group; update(board: OfficeBoard): boolean; dispose(): void }`, `export function createSignBoards(options: { readonly makeCanvas: MakeSignCanvas; readonly anisotropy: number }): SignBoards`.
    - 만들 때: `SIGN_FOOTPRINTS` 자리마다 `zoneSignShape`(frame = `TEAM_COLORS[z].accent`의 `MeshStandardMaterial`) + 판 앞면(카메라 쪽 +z, 크림 판 앞면에서 0.002 앞)에 `PlaneGeometry(판 폭 − 2·SIGN_FRAME, SIGN_PLATE_TALL − 2·SIGN_FRAME)` + `MeshStandardMaterial({ map: CanvasTexture, roughness: 0.85 })`(텍스처 `colorSpace = SRGBColorSpace`, `anisotropy` = 옵션 값); 북쪽 벽 `+N팀` 판(`plaqueShape` + 같은 방식 앞면, 자리·높이는 지금 `buildSigns` 그대로, 크기는 새 `TEAM_OVERFLOW_SIZE`). 이름 `zone-sign-<z>`·`team-plaque`. **처음에는 모두 `visible = false`**.
    - `update(board)`: 구역마다 `visible = board.zones[z] !== null`, `zoneFaceKey`가 지난번과 다를 때만 `drawZoneFace` + `texture.needsUpdate = true`; 판 `visible = board.hiddenTeams > 0`, `plaqueFaceKey`가 다를 때만 다시 그림. **어느 `visible`이든 바뀌었으면 true**(부르는 쪽이 그림자를 한 번 다시 굽는다). `makeCanvas`가 null을 주면 그 면은 텍스처 없는 크림(던지지 않음, 보임 규칙은 그대로).
    - `dispose()`: 텍스처·geometry·material 모두.
  - `office-renderer.ts`: `OfficeRenderer`에 `setBoard(board: OfficeBoard): void`.
  - `three-renderer.ts`: `buildSigns()` 대신 `createSignBoards({ makeCanvas: domSignCanvas(host.ownerDocument), anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) })`를 장면에, `buildWallBoards`는 `wall-boards.ts`에서. `setBoard(board)` = `if (signs.update(board)) renderer.shadowMap.needsUpdate = true`. `destroy`는 장면에서 뺀 뒤 `signs.dispose()`(가구와 같은 순서).
  - `office-scene.ts`: `createSignOverlay`·`signs.update`를 지우고, 틱마다 `renderer.setBoard(director.board())`를 `draw` **앞**에. `resize`는 오버레이만.
  - `overlay-points.ts`: `signPoint`·`zoneOverflowPoint`·`teamOverflowPoint`·`PLATE_SKEW`·`SIGN_TEXT_WIDTH`와 그것만 쓰던 상수(`PLATE_AXIS`·`SIGN_TEXT_*`·`TEAM_PLAQUE_FACE_Z`)·import를 지운다(`headPoint`·`footPoint`만 남음).
  - `overlay.module.css`: `.sign`·`.signLarge`·`.count`·`.sign, .count` 규칙과 그 주석을 지운다.
  - `office-scene-test-kit.ts`: `FakeRenderer`에 `setBoard: Mock<(board: OfficeBoard) => void>`.
  - `demo-all.ts`: 팀 `demo-reports`(z0)를 `demo-quarterly-report-service`로(가운데 줄임이 데모에서도 보이게, 4 행 모두).

- [ ] **Step 1: 실패하는 테스트**
  - `middle-ellipsis.test.ts`(measure = 코드 포인트 수): `("agent-office-feature-branch", 15)` → `"agent-o…-branch"`; `("agent-office", 15)` → 그대로; 최대 3~21마다 결과 길이 ≤ 최대이고 `…` 앞은 원문 앞, 뒤는 원문 끝; `(x, 1)` → `"…"`; `(x, 0)`·`(x, NaN)` → `""`; `("에이전트사무실폴더", 5)` → `"에이…폴더"`; `("a😀b😀c", 4)` → `"a😀…c"`(서로게이트 안 자름).
  - `sign-face.test.ts`(가짜 `SignContext` — 호출을 `{ op, args, fillStyle, font }`로 기록, `measureText` = 글자 수 × 50): 이름이 맞으면 `fillText`에 이름 그대로; 긴 이름 → `…`가 든 글, 앞·뒤가 원문, 잰 폭 ≤ 이름 칸; `hidden` 2·`hiddenWaiting` → `fillStyle` `#ffd23f`인 `fillRect` 뒤 `fillText("!+2", …)`; `hidden` 2·안 기다림 → 칩 `#e6d7b8`·`"+2"`; `hidden` 0 → `+`로 시작하는 글 없음; 칩이 있으면 같은 긴 이름이 더 짧게 줄어듦; 이름 `<img src=x>` → `fillText`에 글자 그대로(S5); 글꼴 문자열에 `OVERLAY_FONT_FAMILY`와 `${round(0.62 × height)}px`; `drawPlaqueFace` 3·기다림 → 바탕 `#ffd23f`·`"!+3팀"`; `zoneFaceKey`는 이름·`hidden`·`hiddenWaiting` 하나만 달라도 다르고 같으면 같음, `null`은 다른 모든 키와 다름; `faceSize(6, 0.9)` → `{ width: 1024, height: round(1024 × 0.82 / 5.92) }`.
  - `sign-boards.test.ts`(three 객체만, 가짜 `makeCanvas`가 그리기 호출을 셈): 처음 `zone-sign-0`~`3`·`team-plaque` 모두 안 보임; 구역 [a, null, b, null]·숨은 팀 0 → 0·2만 보임, 판 안 보임, `update`가 true; 같은 보드 다시 → false, 그리기 수·`texture.version` 그대로(Review Focus 2); 0번 이름만 바뀜 → 0번만 다시 그림·그 `texture.version` + 1, false; 숨은 팀 2 → 판 보임, true; 구역 z 테두리 재질 색 = `TEAM_COLORS[z].accent`; `makeCanvas`가 null → 던지지 않고 보임 규칙 그대로; `dispose` → 텍스처 5개 `dispose`(spy).
  - `office-layout.test.ts`: `SIGN_SIZE` 96×10, `TEAM_OVERFLOW` (301, 10), `TEAM_OVERFLOW_SIZE` 28×14(`ZONE_OVERFLOWS` 단언 지움).
  - `office-props.test.ts`: 기존 팻말·길·문·칸 안 겹침 테스트가 새 폭으로 통과(바꾸지 않음) + `+N팀` 판이 벽 조각 10번 안(`300 ≤ TEAM_OVERFLOW.x`, `x + width ≤ 330`).
  - `office-scene-board.test.ts`(가짜 렌더러): 팀 `alpha` 행 → `fire()` 뒤 `setBoard`가 `zones[0].name === "alpha"`인 보드로 불림, `setBoard`가 `draw`보다 먼저; 오버레이 host에 `[data-part="sign"]`·`[data-part="zone-overflow"]`·`[data-part="team-overflow"]` 없음(Review Focus 1).
  - `overlay-points.test.ts`: 팻말·넘침 점 단언을 지움(머리·발 단언은 그대로).
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현** — `signs.ts`에서 `buildWallBoards`를 먼저 `wall-boards.ts`로 옮기고(내용 그대로) 테스트가 그대로 도는지 본 뒤 나머지. 지운 뒤 `ZONE_OVERFLOW`·`signPoint`·`PLATE_SKEW`·`overlay-signs` grep 0건. 판 높이를 올린 뒤 위 구역 둘째 줄 앉은 캐릭터의 머리·어깨가 판에 가리면 `SIGN_PLATE_TALL`을 0.8로 내리고 보고.
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — 4 viewport + 팻말 확대(`task-12-zoom-signs.png`, 960×608): 이름이 판 표면에 그려지고 판과 함께 기울어짐, 긴 데모 이름 가운데 줄임, `+1` 칩이 판 오른쪽 끝, 판 글 em ≥ 11 CSS px(960×608, 확대 스크린숏에서 잼), 글·판 픽셀 대비 ≥ 4.5:1(두 픽셀 색을 스크린숏에서 뽑아 계산), 기다림 말풍선·"!"이 판 글에 덮이지 않음, 빈 구역이 없는 데모라 `?demo=cycle`에서 팻말이 `team-e`로 바뀌는 장면과 `+N팀` 판(`!+2팀` 노랑). + **B**(캔버스 텍스처로 CSP 위반 0, `blob:`·`data:` 요청 0).
- [ ] **Step 5: 커밋** — `feat(web): 팻말 글을 3D 판 텍스처로 — 판 폭 전체·가운데 줄임, +N 칩·+N팀 판, 빈 구역 판 숨김`

---

### Task 13: 말풍선 — 막힘 빨간 칠·사람 말·순서, 알약 모양, 글꼴, 작은 창 겹침

**Files:**
- Create: `apps/web/src/lib/render/failure-text.ts`·`failure-text.test.ts`, `apps/web/src/lib/render/overlay-status.test.ts`
- Modify: `lib/render/overlay-bubble.ts`, `bubble-layout.ts`·`bubble-layout.test.ts`, `overlay.ts`, `overlay.module.css`, `text-measure.ts`·`text-measure.test.ts`, `overlay-css.test.ts`, `lib/office/demo-all.ts`

**Interfaces:**
- Consumes: `OVERLAY_FONT_FAMILY`(Task 12).
- Produces:
  - `failure-text.ts`(three 없음): `export const FAILED_DEFAULT = "막혔어요"`, `export const FAILURE_REASONS: Readonly<Record<string, string>>` = `rate_limit` 사용량 한도 · `overloaded` 서버 과부하 · `authentication_failed` 로그인 필요 · `oauth_org_not_allowed` 조직 권한 없음 · `account_on_hold` 계정 보류 · `billing_error` 결제 문제 · `invalid_request` 잘못된 요청 · `model_not_found` 모델 없음 · `server_error` 서버 오류 · `max_output_tokens` 출력 길이 한도 · `cloud_credential_error` 클라우드 인증 오류 · `unknown` 알 수 없는 오류(Claude Code hook 문서 `StopFailure` 오류 종류 12 — 주석에 출처, 서버 `state.ts`의 `막힘: ${error}` 형식과의 이음새라고 적음). `export function failureText(bubble: string): string` — `""` → `FAILED_DEFAULT`; `/^막힘: ([a-z_]+)$/`이고 `Object.hasOwn(FAILURE_REASONS, code)` → `` `${FAILED_DEFAULT} · ${이유}` ``; 그 밖 → 받은 글 그대로.
  - `overlay-bubble.ts`: `export const FAILED_Z = 999`; `zIndexOf(f)` = waiting `WAITING_Z`(1000) · failed `FAILED_Z` · 그 밖 `round(f.x + f.y)`; 글 = failed면 `failureText(f.bubble)`, 아니면 지금 규칙(`EMPTY_BUBBLE`에는 waiting `기다리는 중`만 남김).
  - `bubble-layout.ts`: `layoutBubbles(requests, options: { officeWidth: number; maxWidth: number; shownBefore: ReadonlySet<string>; forceWaiting: boolean })` — `forceWaiting`이 false면 rank 0도 후보가 다 겹치면 뺀다(true면 지금처럼 ① 자리). `overlay.ts`는 `forceWaiting: !fit.small`.
  - `text-measure.ts`: `export function measureFont(status: Status): string` = `${waiting·failed면 "bold " : ""}12px ${OVERLAY_FONT_FAMILY}`, `offscreenMeasure`가 이것을 쓴다.
  - `overlay.module.css`: `.tag`의 `font-family`를 `OVERLAY_FONT_FAMILY`와 같은 글로; `.bubble` `border-radius: 11px`; `.bubble.failed, .tail.failed { color: #fbf6ea; background: #c2413a; border-color: #2b1d1a; }` + `.bubble.failed { font-weight: bold; }`; 이름표의 `.failed`는 테두리 색만(지금처럼 — 이름표는 칠하지 않음). 상태 테두리 2px 규칙·꼬리 규칙 그대로.
  - `demo-all.ts`: `z1-unknown` 글 → `답을 기다림`(서버 `BUBBLE.question`과 같은 말), `z3-failed` 글 → `막힘: rate_limit`, `z0-read` 글 → TS 원문 `"src\\auth.ts 읽는 중"`(화면에 역슬래시 하나 — ₩로 안 보이는지 보는 용도. 원문에 역슬래시-u를 쓰지 않는다).

- [ ] **Step 1: 실패하는 테스트**
  - `failure-text.test.ts`: `"막힘: server_error"` → `"막혔어요 · 서버 오류"`; 12 종류 모두 `막혔어요 · ` 뒤가 비지 않고 서로 다름; `""` → `"막혔어요"`; `"막힘: something_new"`·`"막힘: server_error 추가"`·`"<b>막힘</b>"` → 그대로; `"막힘: constructor"`·`"막힘: __proto__"` → 그대로(Review Focus 3).
  - `overlay-status.test.ts`(jsdom): `fitView(960, 576)`에서 failed 프레임(글 `막힘: rate_limit`) → 말풍선 `textContent` `"막혔어요 · 사용량 한도"`·`className`에 `styles.failed`·`zIndex` `"999"`, waiting `"1000"`, working은 `String(round(x + y))`; `fitView(480, 288)`(작은 창)에서 같은 줄 이웃 책상(x 차이 40 논리 px) waiting 둘 → 말풍선 하나만 보임, 두 머리 위 아이콘 칸은 모두 `svg`가 있고 보임; `fitView(960, 576)`에서 같은 둘 → 둘 다 보임(큰 창 규칙 그대로).
  - `bubble-layout.test.ts`: 같은 x waiting 둘 — `forceWaiting: true` → 2개, `false` → 1개(순서상 앞 것); 기존 테스트는 `forceWaiting: true`를 넘겨 그대로.
  - `text-measure.test.ts`: `measureFont("waiting")`·`("failed")`는 `bold `로 시작, `("working")`은 아님, 모두 `OVERLAY_FONT_FAMILY`로 끝남.
  - `overlay-css.test.ts`: `.tag` 규칙에 `font-family: <OVERLAY_FONT_FAMILY>`; `.bubble.failed` 규칙에 `background: #c2413a`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — 4 viewport: 막힘 말풍선 빨간 칠·`막혔어요 · 사용량 한도`·굵게·꼬리 빨강, 말풍선 알약 모양, `src\auth.ts`의 역슬래시가 ₩가 아님(앱 모드 확대 한 장 `task-13-zoom-bubbles.png`), 480×320에서 기다림 말풍선끼리 안 겹침·"!" 보임. + B.
- [ ] **Step 5: 커밋** — `feat(web): 막힘 말풍선 빨간 칠·사람 말 — 오류 종류를 한국어로, 기다림 다음 순서, 알약 모양, 글꼴 순서, 작은 창 기다림 겹침은 숨김`

---

### Task 14: 이름표 — 같은 구역 두 리드 구분, 11px, `서브`

**Files:**
- Create: `apps/web/src/lib/render/lead-label.ts`·`lead-label.test.ts`, `apps/web/src/lib/render/director-leads.test.ts`
- Modify: `lib/render/director.ts`(tick 끝 한 줄 + import — 224줄이라 250 안), `lib/render/role.ts`·`role.test.ts`, `lib/render/overlay.module.css`(`.label`), `features/office/office-view.module.css`(`.reconnecting`), `lib/office/demo-all.ts`, (순서 단언이 있으면) `lib/render/demo-teams.test.ts`

**Interfaces:**
- Consumes: `middleEllipsis`(Task 12), `zoneOfDesk`(Task 11), `AgentView.branch`(계약 그대로 — 서버가 세션 cwd의 git 브랜치를 이미 보냄).
- Produces:
  - `lead-label.ts`(three 없음): `export const BRANCH_TAIL_MAX = 8`, `export function branchTail(branch: string | null): string | null` — null·`""` → null, 마지막 `/` 뒤(비면 null), `middleEllipsis(꼬리, 8, s => Array.from(s).length)`. `export function labelLeads(frames: readonly CharacterFrame[], branchOf: (key: string) => string | null): readonly CharacterFrame[]` — `lead && visible && zoneOfDesk(deskId) !== null`인 프레임을 구역별로 묶고, 둘 이상인 구역만: 모든 꼬리가 null이 아니고 서로 다르면 `label` = 꼬리, 아니면 `리드 1`·`리드 2`…(프레임 순서 = 온 순서). **바꾸지 않는 프레임은 같은 객체 그대로**(Review Focus 6).
  - `director.ts`: `tick`이 `labelLeads(frames, (key) => cast.get(key)?.target.branch ?? null)`을 돌려준다.
  - `role.ts`: 모르는 서브 기본 글 `SUBAGENT.text` `"서브에이전트"` → `"서브"`.
  - CSS: `.label { font-size: 11px; line-height: 14px; }`, `.reconnecting { font-size: 11px; }`. 이름표 최대 폭 `LABEL_MAX_LOGICAL` 28은 그대로(설계 §2.4 — 넓히면 이웃 역할 아이콘과 겹침).
  - `demo-all.ts`: `Spec` 끝에 `branch: string | null` 칸(다른 행은 null), `z1-lead-a` `"main"`·`z1-lead-b` `"stage-5/office-3d"`, `z1-lead-b`를 `z1-extra` 앞으로 옮겨 리드 둘이 보이고 `z1-extra`가 숨는다(`+1`은 그대로).

- [ ] **Step 1: 실패하는 테스트**
  - `lead-label.test.ts`: `branchTail("stage-5/office-3d")` → `"offi…-3d"`, `("main")` → `"main"`, `("feature/")`·`("")`·`(null)` → null; 같은 구역(책상 0·1) 리드 둘 `main`·`stage-5/office-3d` → `"main"`·`"offi…-3d"`; 같은 브랜치 → `"리드 1"`·`"리드 2"`; 하나가 null → 번호; 다른 구역 리드 둘 → `"리드"` 그대로·**같은 객체**(`toBe`); `visible: false` 리드는 셈에서 빠짐; 리드 아닌 프레임은 같은 객체.
  - `director-leads.test.ts`(`director-test-kit.ts` 사용): 같은 `folder`의 메인 둘(브랜치 `main`·`stage-5/office-3d`) → `tick` 프레임의 리드 라벨이 위 값; 하나만 → `"리드"`.
  - `role.test.ts`: `agentType` null인 서브 → `{ icon: "ring", text: "서브" }`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — 1920×1009·960×608: z1 리드 둘의 이름표 `main`·`offi…-3d`(왕관 아이콘 옆), 이름표 글 11px, 이웃 이름표·역할 아이콘과 안 겹침. + B.
- [ ] **Step 5: 커밋** — `feat(web): 이름표 — 같은 구역 두 리드는 브랜치 꼬리로, 글자 11px, 모르는 서브는 '서브'`

---

### Task 15: 모아 보기 — 제목 띠 칩·창 제목

**Files:**
- Create: `apps/web/src/lib/office/office-summary.ts`·`office-summary.test.ts`, `apps/web/src/features/office/app-title-bar-summary.test.tsx`, `apps/web/src/features/office/office-scene-hidden.test.ts`
- Modify: `features/office/app-title-bar.tsx`·`app-title-bar.module.css`·`app-title-bar.test.tsx`(새 props), `office-view.tsx`·`office-view.test.tsx`, `office-scene.ts`, `office-scene-test-kit.ts`(필요하면)
- Delete: `apps/web/src/lib/office/waiting-title.ts`·`waiting-title.test.ts`(`windowTitle`이 대신)

**Interfaces:**
- Produces:
  - `office-summary.ts`(React 없음): `export interface StatusCounts { readonly waiting: number; readonly failed: number }`, `export interface HiddenTeams { readonly count: number; readonly waiting: boolean }`, `export const NO_HIDDEN_TEAMS: HiddenTeams = { count: 0, waiting: false }`, `export function countStatuses(agents: readonly AgentView[]): StatusCounts`(숨은 팀 행 포함 전체), `export type SummaryKind = "waiting" | "failed" | "hidden" | "hidden-waiting"`, `export interface SummaryPart { readonly kind: SummaryKind; readonly text: string }`, `export function summaryParts(counts: StatusCounts, hidden: HiddenTeams): readonly SummaryPart[]` — 순서 기다림·막힘·숨은 팀, 0은 뺌, 글 `기다림 N`·`막힘 N`·`숨은 팀 N`(기다림이면 kind `hidden-waiting`·글 `숨은 팀 N(기다림)`). `export function windowTitle(base: string, counts: StatusCounts): string` — 둘 다 0이면 `base`, 아니면 `(기다림 N · 막힘 M) base`(0인 쪽은 뺌).
  - `office-scene.ts`: `OfficeSceneOptions.onHiddenTeams?: (hidden: HiddenTeams) => void` — 틱마다 보드의 `{ count: hiddenTeams, waiting: hiddenTeamsWaiting }`이 마지막으로 알린 값(처음 `NO_HIDDEN_TEAMS`)과 다를 때만 부른다.
  - `AppTitleBar(props: { summary: readonly SummaryPart[] })` — 제목 뒤 `<span className={styles.summary} role="status">` 안에 칩 `<span className={kind별 클래스}>{text}</span>`(React 텍스트 — S5). 칩은 클릭 없는 글이라 띠 끌기 영역 그대로(Windows title bar 지침).
  - `app-title-bar.module.css`: `.summary { display: flex; gap: 4px; min-width: 0; overflow: hidden; }`, `.chip { flex: none; padding: 0 6px; border-radius: 4px; font: 12px/20px "Segoe UI Variable Text", "Segoe UI", system-ui; }`, `.chipWaiting { background: #ffd23f; color: #2b1d1a; font-weight: 600; }`, `.chipFailed { background: #c2413a; color: #fbf6ea; font-weight: 600; }`, `.chipHidden { box-shadow: inset 0 0 0 1px #f1e4c8; }`, `.chipHiddenWaiting { box-shadow: inset 0 0 0 1px #ffd23f; }`, `.inactive .summary { opacity: 0.6; }`(비활성 창 지침). 제목은 지금처럼 말줄임 가능, 아이콘은 늘 보임.
  - `office-view.tsx`: `OfficeView`가 `countStatuses(snapshot.agents)`로 `document.title = windowTitle(mode === "app" ? APP_TITLE : "agent-office", counts)`(앱 모드 기준 이름 = 제목 띠 `에이전트 사무실` — Electron이 이 제목을 창 제목·작업 표시줄에 씀). `OfficeStage`가 `useState(NO_HIDDEN_TEAMS)`를 `onHiddenTeams`로 장면에 넘기고(처음 받은 함수만 쓰는 지금 `mountRef` 방식처럼 ref로), 앱 모드는 `<AppTitleBar summary={summaryParts(counts, hidden)} />`, 브라우저 모드는 연결 상태 줄 뒤에 ` · ` + 칩 글들(` · `로 이음).

- [ ] **Step 1: 실패하는 테스트**
  - `office-summary.test.ts`: waiting 3·failed 1·working 2 행 → `{ waiting: 3, failed: 1 }`; `summaryParts({3, 1}, { count: 2, waiting: true })` → `[{waiting, "기다림 3"}, {failed, "막힘 1"}, {hidden-waiting, "숨은 팀 2(기다림)"}]`; 모두 0 → `[]`; `windowTitle("에이전트 사무실", {1, 0})` → `"(기다림 1) 에이전트 사무실"`, `{2, 1}` → `"(기다림 2 · 막힘 1) 에이전트 사무실"`, `{0, 1}` → `"(막힘 1) 에이전트 사무실"`, `{0, 0}` → 그대로.
  - `app-title-bar-summary.test.tsx`: 칩 글이 순서대로·자식이 텍스트 노드뿐(S5), `role="status"`, kind별 클래스; `summary` `[]` → 칩 0개(상태 영역은 있음).
  - `office-view.test.tsx`: 브라우저 모드 waiting 1 → `document.title` `"(기다림 1) agent-office"`(그대로), 연결 줄에 `기다림 1`; 앱 모드 waiting 1·failed 1 → `"(기다림 1 · 막힘 1) 에이전트 사무실"`, 제목 띠에 칩 둘.
  - `office-scene-hidden.test.ts`(가짜 렌더러): 팀 5개(구역 넷 + 하나) → `fire()` 뒤 `onHiddenTeams`가 `{ count: 1, waiting: false }`로 한 번; 다시 `fire()` → 더 안 불림; 숨은 팀 메인이 waiting → `{ count: 1, waiting: true }`; 팀이 빠져 0 → `NO_HIDDEN_TEAMS`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현** — `waitingTitle`을 지운 뒤 grep 0건.
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A — 앱 모드 960×608·480×320: 제목 띠에 `기다림 N`·`막힘 1`·`숨은 팀 2(기다림)` 칩, 480 폭에서도 아이콘·창 버튼 자리 그대로(칩이 잘리면 말줄임/잘림, 겹치지 않음), 창이 비활성(`page.evaluate`로 `blur` 흉내)이면 흐림; 브라우저 모드 연결 줄. + B.
- [ ] **Step 5: 커밋** — `feat(web): 모아 보기 — 제목 띠에 기다림·막힘·숨은 팀 칩, 창 제목(작업 표시줄)에 기다림·막힘 수`

---

### Task 16: 그리는 픽셀 예산 — 최대화 GPU 줄이기

**Files:**
- Create: `apps/web/src/lib/render3d/pixel-budget.ts`·`pixel-budget.test.ts`
- Modify: `lib/render3d/three-renderer.ts`(`setViewport`, 지역 `MAX_PIXEL_RATIO` 지움)

**Interfaces:**
- Produces(`pixel-budget.ts`, three 없음): `export const MAX_PIXEL_RATIO = 2`, `export const MAX_RENDER_PIXELS = 960 * 576 * 4`(기본 창을 비율 2로 — 근거 주석: Task 9 측정 기본 창 2.2M px GPU 12.1%, 최대화 4.45M px 21.1%), `export function renderPixelRatio(cssWidth: number, cssHeight: number, dpr: number): number` — `d` = dpr가 유한·양수면 그대로 아니면 1, `w`·`h`도 같은 규칙(1), `cap = min(d, MAX_PIXEL_RATIO)`, `budget = √(MAX_RENDER_PIXELS / (w × h))`, 결과 `max(min(cap, budget), min(cap, 1))`.
- `three-renderer.ts` `setViewport(fit, dpr)`: `renderer.setPixelRatio(renderPixelRatio(fit.cssWidth, fit.cssHeight, dpr))`.

- [ ] **Step 1: 실패하는 테스트** — `pixel-budget.test.ts`: `(960, 576, 2.5)` → 2(기본 창은 지금과 같음); `(960, 576, 1)` → 1; `(1395, 797, 2.5)`(이 PC 최대화 사무실 영역) → `√(MAX_RENDER_PIXELS / (1395 × 797))`(9자리), 그리고 `w × h × r² ≤ MAX_RENDER_PIXELS + 1e-6`; `(3840, 2160, 1)` → 1(1 밑으로 안 내려감); `(3840, 2160, 0.75)` → 0.75; `(480, 288, 3)` → 2; `(NaN, 0, NaN)` → 1; 결과가 늘 유한·양수(Review Focus 5).
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format, 전체 검사. 화면 확인 A + 이 Task만 더함: `run-code` 새 context `deviceScaleFactor: 2`, viewport 1920×1009 앱 모드 → `document.querySelector("canvas").width`가 `round(1920 × renderPixelRatio(1920, 977, 2))` ±1, 960×608은 `1920`; 스크린숏에서 3D가 눈에 띄게 흐리지 않고 DOM 글은 선명(`task-16-dpr2-1920x1009.png`). + B.
- [ ] **Step 5: 커밋** — `fix(web): 최대화 GPU 줄이기 — 그리는 픽셀을 기본 창만큼으로 묶는 예산, 기본 창 화질 그대로`
- 대안(Task 17 측정이 기준을 못 넘을 때만, 컨트롤러가 고침 라운드로 지시): `mountThreeRenderer`가 처음 `window.devicePixelRatio ≥ 2`면 `antialias: false`(설계 §2.8 ②) — 렌더러를 만들 때만 정해지므로 이 조건 하나, 테스트는 판단 함수(`wantsAntialias(dpr)`)로.

---

### Task 17: 설치판 확인·측정·재점검 (컨트롤러)

- [ ] **Step 1:** 브랜치 끝에서 `pnpm format:check && pnpm turbo run typecheck lint test build --force` 3회 연속 통과. `apps/web/src`에 `overlay-signs`·`ZONE_OVERFLOW`·`signPoint`·`PLATE_SKEW`·`waitingTitle`·`SIGN_Z` grep 0건, 5단계 Task 8 고아 검사 스크립트(scratchpad `stage-5/task-8-orphans.mjs`)로 고아 0.
- [ ] **Step 2: 설치판(B')** — 새 설치 파일로 교체·실행(4280 확인).
- [ ] **Step 3: 완료 기준(설계 §5)** — 실제 Claude Code 세션으로:
  1. 데모 장면은 Task 10~16 스크린숏으로(설치판은 데모 없음) — 설계 §5 표의 데모 행을 하나씩 대조.
  2. 이 저장소 `.claude/worktrees/` 세션 둘(서로 다른 브랜치) → 같은 구역, 리드 이름표가 브랜치 꼬리로 갈림. 사용자의 `example-repo` 저장소 세션과 이 저장소 세션의 팻말이 기본 창에서 `example-repo`·`agent-office`처럼 구분됨. 구역 색 깔개·판 테두리·이름표 띠.
  3. 창 제목: `(Get-Process agent-office | Where-Object MainWindowTitle).MainWindowTitle`이 기다림이 있을 때 `(기다림 N…) 에이전트 사무실`(작업 표시줄 이름과 같은 값), 없을 때 `에이전트 사무실`. 제목 띠 칩이 같은 수.
  4. 기본 창·최대화·1920×420 근처(창을 그 크기로 — 작은 창 규칙) shot4 스크린숏.
  5. 측정 — Task 9와 같은 방법(scratchpad `stage-5/t9-measure.ps1`, 창이 가려지지 않은 상태로 30초씩): 기본 창·최대화·최소화. 기준 **기본 창 CPU ≤ 5%·GPU 3D ≤ 13%, 최대화 CPU ≤ 5%·GPU 3D ≤ 15%, 최소화 0 근처**. 넘으면 Task 16 대안을 고침 라운드로 넣고 다시 측정.
  6. 바깥 요청 0: 앱 프로세스 `Get-NetTCPConnection` 원격 주소 모두 127.0.0.1.
- [ ] **Step 4: impeccable 재점검** — 5단계 Task 9와 같은 dual-agent(A 디자인 리뷰 — Task 10~17 스크린숏·시제품 비교, B — `impeccable detect --json apps/web/src` + `?demo=all` 960×608 브라우저 오버레이). 목표: P0·P1 0건, 검출기 undersized-ui-text·low-contrast 0건, 휴리스틱 14/32보다 오름. 새 P0·P1이 나오면 ★② 전에 고침 라운드.
- [ ] **Step 5:** 확인용 세션 정리, 포트 확인. ★②에 올릴 것: 설계 §5 표 대조 결과와 스크린숏, 측정표(5단계 Task 9 값과 나란히), 재점검 요약, 6단계로 넘긴 목록(설계 §3).

---

## 마무리

Task마다 `reviewer`(항상) + `security`(Task 12·13·14·15) → 최종 전체 리뷰(가장 성능 좋은 모델, Task 10~16 범위) → Task 17 → ★② 한 번 더 → 머지(5단계 계획과 같은 절차) → worktree·브랜치 삭제 → `docs-writer`(사용자 확인 뒤, 5단계 마무리 목록에 더해):
- 프론트엔드 규칙: 팻말 글은 3D 판 텍스처(캔버스 `fillText`, 키가 바뀔 때만 다시 그림, 판 보임이 바뀔 때만 그림자 굽기), 팀 색 = 구역 색 4(값·근거), 작은 창 = 방 배율 기준, 픽셀 예산, 막힘 말풍선·순서(기다림 1000 > 막힘 999), 작은 창 기다림 겹침 숨김, 리드 브랜치 구분, 글자 하한 11px·글꼴 순서, 제목 띠 칩·창 제목.
- 보안 규칙 S5: 캔버스 `fillText`(텍스처 글), 텍스처는 URL을 만들지 않음(`toDataURL` 등 금지).
- 테스트 전략: 가짜 2D 컨텍스트로 그리기 순수 함수 테스트, CSS 값 이음새 테스트(`overlay-css.test.ts`).
- PRD·로드맵: 6단계(다듬기)에 설계 §3 표의 넘긴 항목.

## 자체 점검

**Task 사이 공유 파일**

| 파일 | 고치는 Task | 겹침 처리 |
|---|---|---|
| `lib/render/overlay.module.css` | 11(`.label` 띠·`.team*`), 12(`.sign`·`.count` 지움), 13(글꼴·알약·막힘 칠), 14(`.label` 11px) | 차례대로. `.label`은 11이 띠, 14가 크기 — 서로 다른 속성 |
| `lib/render/overlay-css.test.ts` | 11(만듦 — 팀 색), 13(글꼴·막힘 바탕) | 13은 단언만 더함 |
| `lib/render/overlay.ts` | 11(이름표 팀 클래스), 13(`forceWaiting`) | 다른 함수(`writeLabel`·`update`) |
| `lib/render3d/three-renderer.ts` | 11(구역 깔개), 12(팻말 보드·`setBoard`·`wall-boards`), 16(픽셀 비율) | 198줄 + 약 20 — 250 안 |
| `lib/render3d/signs.ts` | 12만(모양만 남기고 `wall-boards.ts`로 나눔) | 11은 손대지 않음(판 테두리 색은 12가 `TEAM_COLORS`로) |
| `lib/render3d/office-props.ts` | 11(`zoneRugs` 지움), 12(주석) | 250줄 — 줄이기만 |
| `features/office/office-scene.ts` | 12(`setBoard`, 팻말 오버레이 지움), 15(`onHiddenTeams`) | 12가 줄이고 15가 더함 |
| `features/office/office-scene-test-kit.ts` | 12(`setBoard` 가짜), 15(필요하면) | — |
| `lib/office/demo-all.ts` | 12(긴 팀 이름), 13(글 셋), 14(`branch` 칸·순서) | 14가 `Spec` 모양을 바꾸므로 마지막 |
| `lib/render/view-fit.ts` | 10만 | — |
| `lib/render/director.ts` | 14만(한 줄) | 224 → 약 227 |

**Task 사이 인터페이스**

| 만드는 Task | 이름 | 쓰는 Task |
|---|---|---|
| 10 | `isSmallOffice(cssWidth, cssHeight)`, `SMALL_PX_PER_UNIT`, `fitView().small`(방 배율) | desktop 이음새 테스트, 13(`fit.small` → `forceWaiting`) |
| 11 | `TEAM_COLORS`·`TeamColor`, `zoneOfDesk`, `teamColorOf`, `buildZoneRugs` | 12(판 테두리), 14(`zoneOfDesk`) |
| 12 | `middleEllipsis`·`ELLIPSIS`, `OVERLAY_FONT_FAMILY`, `OfficeRenderer.setBoard`, `createSignBoards`·`SignBoards.update(): boolean`, `countText` | 13(`OVERLAY_FONT_FAMILY`), 14(`middleEllipsis`), 15(가짜 렌더러 `setBoard`) |
| 13 | `failureText`·`FAILED_Z`, `layoutBubbles({ forceWaiting })`, `measureFont` | — |
| 14 | `labelLeads`·`branchTail` | — |
| 15 | `countStatuses`·`summaryParts`·`windowTitle`·`HiddenTeams`·`NO_HIDDEN_TEAMS`, `onHiddenTeams` | — |
| 16 | `renderPixelRatio`·`MAX_RENDER_PIXELS` | 17(측정) |

**각 Task 안 일관성**

- Task 10: 시그니처 변경과 유일한 바깥 사용처(desktop 이음새 테스트)를 한 커밋에 — 중간에 깨지는 커밋 없음. `overlay-3d.test.ts`의 `fitView(700, 420)`은 새 규칙에서도 작은 창(19.35 < 19.9)이라 그대로 둔다.
- Task 11: 깔개를 `PROPS`에서 빼고 `zone-rugs`로 더하는 일이 한 커밋 — 깔개가 둘 그려지거나 빠지는 커밋 없음. CSS 팀 색과 TS 상수는 이음새 테스트가 묶는다.
- Task 12: DOM 팻말을 지우는 일과 3D 글을 더하는 일이 한 커밋(글이 두 번 보이거나 안 보이는 커밋 없음). `ZONE_OVERFLOWS`를 지우면 `overlay-points`·`overlay-signs`·`office-layout.test`가 함께 바뀐다 — 모두 Files에 있다. `SIGN_SIZE` 폭이 바뀌면 `SIGN_FOOTPRINTS`가 따라오고 `office-props.test`의 길·칸 안 겹침이 새 폭을 검증한다. 판 높이가 뒤 줄을 가리면 0.8로 내리는 탈출구를 Step 3에 적었다.
- Task 13: `.failed` 칠을 `.bubble.failed`·`.tail.failed`로 좁혀 이름표(같은 상태 클래스를 씀)는 칠하지 않는다. 막힘 굵게는 CSS와 `measureFont` 둘 다(폭 재기가 실제 글과 같게). 기존 `layoutBubbles` 호출·테스트는 `forceWaiting: true`로 지금 동작 그대로.
- Task 14: 이름표 폭은 그대로라 이웃 겹침 규칙이 안 바뀐다. 리드 라벨은 감독 안에서 정해져 오버레이·렌더러는 모른다. `demo-all`의 `Spec` 모양 변경은 이 Task가 마지막으로 만지는 데모 변경.
- Task 15: 창 제목 기준 이름이 모드마다 다르다(앱 `에이전트 사무실` — 제목 띠와 같게, 브라우저 `agent-office` — 지금 그대로). `waitingTitle`을 지우고 쓰는 곳이 `office-view.tsx` 하나라 함께 바뀐다. 숨은 팀 수는 장면이 바뀔 때만 알려 React 렌더가 틱마다 돌지 않는다.
- Task 16: 기본 창(960×576, dpr ≥ 2)의 결과가 2라 지금 화질·측정 기준선이 그대로다. 대안(MSAA 끄기)은 측정 실패 때만.
- 250줄: 꽉 찬 파일(`office-props.ts`·`office-scene.test.ts`·`overlay-3d.test.ts`·`team-seating.ts`·`director.test.ts`·`character-view.ts`)에는 더하지 않는다 — 새 테스트는 모두 새 파일(`overlay-team`·`overlay-status`·`office-scene-board`·`office-scene-hidden`·`director-leads` 등).
