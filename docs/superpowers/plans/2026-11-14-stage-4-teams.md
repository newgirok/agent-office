# 4단계 프로젝트별 팀 구역 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사무실을 480×288로 넓혀 프로젝트마다 팀 구역(4개 × 6자리)에 앉히고, 이름표를 역할(아이콘 + 짧은 글자)로 바꾸며, 자리가 모자라도 기다림은 화면에 남게 한다. 오래 조용한 리드는 소파에서 쉬고, 말풍선은 서로 겹치지 않는다.

**Architecture:** 서버는 `AgentView.folder`에 "프로젝트 이름"(worktree·하위 폴더를 저장소로 묶은 값)을 담는다 — 계약 타입은 그대로. 화면은 순수 모듈 셋(팀 정하기 `team-key` · 구역 안 자리 `zone-seating` · 구역과 바꾸기 `team-seating`)이 `AgentView[]`에서 자리를 정하고, 감독(`director.ts`)이 그 자리·쉼 칸·역할을 프레임으로 내며, DOM 오버레이가 팻말·`+N`·말풍선 배치를 맡는다. 데스크톱은 기본·최소 창 크기 상수만 바꾼다.

**Tech Stack:** Node 24 · TypeScript 6 strict · Hono 4 + ws · React 19 + Vite 8 + PixiJS 8 · Electron 45 · Vitest 5 — 새 의존성 없음

**Spec:** [docs/superpowers/specs/2026-11-14-stage-4-teams-design.md](../specs/2026-11-14-stage-4-teams-design.md) — 실행자는 이 계획과 설계를 함께 읽는다. 좌표·규칙의 근거는 설계에 있고, 이 계획은 파일·이름·값·테스트를 정한다.

## Global Constraints

- 영향: web(Task 1~9) · server(Task 10) · desktop(Task 11). **shared·hooks는 바꾸지 않는다**(`AgentView` 타입 그대로, hook 다시 설치 없음). 새 의존성 없음.
- 🔴 승인 필수 영역은 **새 에셋 하나**(역할 아이콘 8개, 리드 의자, 팻말, `+N팀` 판, `sofa-rest` 자세 — 모두 코드 속 픽셀 배열). Task 1 **첫 커밋**에 에셋 대장 줄을 먼저 넣는다(★①에서 승인). 그 밖의 docs는 작업 브랜치에서 고치지 않는다(머지 뒤 docs-writer).
- 값(설계 그대로): 사무실 논리 **480×288**, 타일 16, 구역 4 × 6자리(머리 자리 1 + 멤버 5) = 24자리, 기본 창 **기기 픽셀 960×576**, 최소 창 **480×288 CSS**, 쉬기 **600 000ms**(10분), 쉼 칸 4, 이름표 글자 최대 폭 `28 × 배율` CSS px, 팻말 글자 최대 폭 `(64 − 4) × 배율`, 말풍선 최대 폭 192(작은 창 `min(192, 사무실 CSS 폭 × 0.3)`), 끝남 말풍선 **"다 했어요, 다음은?"**, `MIN_POSE_MS` 600 그대로, 12fps 그대로.
- **컨트롤러 결정 — 걷기 속도 1.5배**: `WALK_TILES_PER_SEC` 3 → **4.5**(`character-machine.ts`). 사무실이 넓어져 구역 들르기(도착 뒤 600ms 표시)가 다음 상태 전에 끝나게 한다. 끝에서 끝 약 30타일 ≈ 6.7초.
- 작은 창(CSS 배율 < 2): 기다림·막힘 말풍선만, 이름표 글자 숨김(역할 아이콘은 그림), 팻말·`+N`·`+N팀`은 보임.
- S5: 팻말·역할 글자·원래 이름·`+N` 모두 `textContent`만(`innerHTML` 금지). S6: 팀·자리 배정은 메모리에만. 역할 아이콘에 상태색 **`J`(노랑)·`R`(빨강)·`G`·`V`(초록)를 쓰지 않는다**.
- `pixi.js`는 `pixi-renderer.ts` 한 파일에서만 import. 매 틱 레이아웃 읽기 금지(말풍선 폭은 글이 바뀔 때만 잰다). 그리는 경로는 모르는 key에 던지지 않는다.
- TypeScript strict, `any` 금지, kebab-case, 상대 import에 `.ts` 확장자. **새 파일·고친 파일 모두 250줄 이하**(이미 넘는 `state.ts`·`state.test.ts`는 늘리지 않는 쪽으로 — 새 함수는 새 파일에), Write/Edit 한 번에 약 150줄 이하.
- **Write/Edit 파라미터에 역슬래시-u 뒤 16진 네 자리 이스케이프를 쓰지 않는다** — 도구 입력에서 실제 (보이지 않는) 문자로 바뀐다. 그런 문자가 필요하면 `String.fromCharCode(0x…)`로 만든다. 커밋 전 바꾼 파일에 제어·보이지 않는 문자가 없는지 확인.
- `npx` 금지(`pnpm exec`). 사용자 실제 `~/.claude`·`~/.agent-office`에 쓰지 않는다(테스트는 임시 폴더).
- **설치된 앱이 4280을 쓰고 있다.** 서버(4280)를 띄우는 확인은 하지 않는다 — 데모 화면은 서버가 필요 없다. 어떤 포트든 띄우기 전 `Get-NetTCPConnection -LocalPort <p> -ErrorAction SilentlyContinue`로 비었는지 보고, 자기가 띄운 것만 끈다.
- 커밋: `type(scope): 한국어 요약 — 세부`, scope `web`·`server`·`desktop`·`docs`, `Co-Authored-By` 없음, push 금지. 서브에이전트 지시·보고는 한국어. 커밋 전 `pnpm format:check`와 해당 패키지 `typecheck`·`lint`·`test`(web·desktop은 `build`까지): `pnpm --filter @agent-office/<패키지> <명령>`.
- 화면을 확인하려고 임시로 파일을 바꿀 때는 바꾸기 전 파일을 scratchpad에 복사해 두고 그 복사본으로 되돌린다(`git checkout`으로 되돌리지 않음).

### 화면 확인(공통 절차 — 화면 Task 끝에 한 번)

1. 4281이 비었는지 확인 → `pnpm --filter @agent-office/web dev`를 백그라운드로(Vite만, 서버 없음).
2. playwright-cli로 `http://127.0.0.1:4281/?demo=all`·`?demo=cycle` 브라우저 모드 스크린숏.
3. 앱 모드 흉내: `playwright-cli run-code`로 새 context(`deviceScaleFactor` 1, viewport 480×288 · 960×576 · 1440×864 = 배율 1·2·3)를 만들고 `addInitScript`로 `window.agentOffice = { readToken: () => "", onVisibility: () => () => {} }`와 `navigator.windowControlsOverlay`(`visible: true`, `getTitlebarAreaRect()` = `{ x: 0, y: 0, width: innerWidth - 92, height: 28 }`, `addEventListener`·`removeEventListener`는 빈 함수)를 심은 뒤 같은 두 주소. 화면 배율 흉내: `deviceScaleFactor` 1.25 + viewport 768×461, 1.5 + 640×384 → 둘 다 2배로 그려지는지.
4. 파일은 scratchpad `stage-4/task-<N>-<장면>.png`. 보고서에 경로와 눈으로 본 점(겹침·잘림·창 버튼 띠 피하기). 띄운 Vite를 끄고 4281이 빈 것 확인.

## 브랜치와 순서

| 브랜치 | Task | 시작점 | 앱 |
|---|---|---|---|
| A `stage-4/server` | 10 | `stage-4/plan` | server |
| B `stage-4/web` | 1~9(차례대로) | `stage-4/plan` | web(+ 에셋 대장 한 줄) |
| C `stage-4/desktop` | 11 | B의 Task 9 끝 | desktop |

근거: A와 B는 앱이 달라(계약 변경 없음) 동시에 한다. desktop 이음새 테스트(`window-scale-seam.test.ts`)가 web의 `fitDeviceScale`·480×288을 import하므로 **C는 B 위에서** 시작한다. B만으로는 그 테스트가 깨진다(기본 창 640×384가 1배로 판정) — **B에서는 web 패키지 검사만 돌리고 이 한 실패는 예상된 것**이며, 전체 검사(`pnpm turbo run typecheck lint test build`)는 C에서 처음 통과한다. web 안에서는 나누지 않는다(병렬 규칙).

머지(★② 뒤): A `--ff-only` → push. 그다음 C를 최신 main 위로 rebase → C `--ff-only`(B 커밋이 함께 들어감) → push. **B 끝만 따로 push하지 않는다**(push 전 검사가 이음새 테스트에서 멈춘다).

## Review Focus

1. **이벤트 폭주 — 같은 목록이나 순서만 다른 목록이 1초에 수십 번 옴** → 자리·구역이 한 칸도 바뀌지 않는다(바꾸기 계기는 숨은 쪽의 기다림뿐). → Task 4 `team-seating` "같은 입력 100번" 테스트, Task 5 감독 테스트.
2. **서브 이벤트가 메인보다 먼저 옴(서버를 세션 도중에 켬), 메인 행이 30분 정리로 먼저 사라짐** → 서브는 임시 팀에 앉았다가 메인이 처음 보일 때 **한 번만** 옮기고, 메인이 사라져도 그 팀에 남는다. → Task 4 `team-key` 테스트, Task 5 재생 테스트.
3. **Windows 경로 변형** — 끝 구분자, `.Claude\Worktrees` 대소문자, `.git` 파일의 `gitdir:`이 `/`·`\` 섞임, 서브모듈 형식 `gitdir: ../.git/modules/x`, superpowers `.worktrees/<이름>` → 같은 저장소면 같은 이름, 엉뚱한 이름(`worktrees`·`.git`·`modules`)이 팻말에 안 나온다. → Task 10 테스트.
4. **시계 어긋남** — `updatedAt`이 `Date.now()`보다 미래(시계 조정), 데모의 `updatedAt: 0` → 미래면 쉬지 않고, 데모는 지금 시각 기준이라 모든 리드가 소파로 가지 않는다. → Task 7 `rest` 테스트, Task 9 데모 테스트.
5. **팀이 밀려나는 순간 그 팀원이 걷는 중·구역 칸·쉼 칸에 있음** → 모두 그 틱에 안 보이고, 칸은 풀려 다른 캐릭터가 바로 쓰며, 다시 보이면 문에서 걸어 들어온다(움직임 줄이기면 바로 자리). → Task 5·7 감독 테스트.

---

### Task 1: 새 그림 — 역할 아이콘·리드 의자·팻말·`+N팀` 판·소파 자세 🔴 (브랜치 B)

**Files:**
- Modify: `docs/operations/asset-provenance.md`(표에 한 줄 — **이 Task 첫 커밋, 그림보다 먼저**)
- Create: `apps/web/src/lib/render/sprites/character/role-icons.ts`·`role-icons.test.ts`, `apps/web/src/lib/render/sprites/character/rest-poses.ts`, `apps/web/src/lib/render/sprites/office/team-signs.ts`
- Modify: `sprites/office/desks.ts`(`chair-lead`), `sprites/office-sprites.ts`(`TEAM_SIGN_SPRITES` 합치기)·`office-sprites.test.ts`, `sprites/character-sprites.ts`(`Pose`에 `RestPose`, `ROLE_ICON_SPRITES`·`MARK_SPRITES` 내보내기)·`character-sprites.test.ts`

**Interfaces:**
- Produces:
  - `role-icons.ts`: `export type RoleIcon = "crown" | "hammer" | "glasses" | "shield" | "compass" | "set-square" | "book" | "ring"`, `export const ROLE_ICON_SPRITES: Readonly<Record<RoleIcon, SpriteDef>>` — 모두 7×7, 모양은 설계 §3.2 표(왕관 = 크림 `C`·차콜 `X`, 금색 아님).
  - `character-sprites.ts`: `export const MARK_SPRITES: Readonly<Record<string, SpriteDef>>` = `ICON_SPRITES` + 역할 아이콘을 `role-<이름>` key로(예 `role-crown`). 렌더러가 머리 위 아이콘과 역할 아이콘을 한 맵으로 굽는다(Task 3).
  - `rest-poses.ts`: `export type RestPose = "sofa-rest"`, `export const REST_POSES: Readonly<Record<RestPose, PoseArt>>` — 20×26 틀, 발 기준점 `CHARACTER_FOOT` 그대로(소파 앉는 면에 엉덩이, 다리 앞으로). 프레임 수는 빌더(1~2).
  - `OFFICE_SPRITES`에 `chair-lead`(20×13, 등받이 높은 의자), `zone-sign`(64×10, 가운데에 글자 들어갈 빈 판), `team-overflow`(22×12, 벽에 거는 작은 판).
- 에셋 대장 줄(내용 그대로, 경로·명령은 기존 줄처럼 백틱): 에셋 = `apps/web/src/lib/render/sprites/character/role-icons.ts`·`rest-poses.ts`, `sprites/office/team-signs.ts`, `desks.ts`의 `chair-lead`(4단계 — 역할 아이콘 8개 7×7, 소파에 앉은 자세, 팻말 64×10, `+N팀` 판 22×12, 리드 의자 20×13) · 만든 방법 = 직접 제작(코드 속 픽셀 배열, Claude Code가 그림. 기존 팔레트만 씀) · 라이선스 = 저장소 라이선스와 같음 · 표기 의무 = 없음 · 증빙 = 커밋 해시(`git log -- apps/web/src/lib/render/sprites`) · 넣은 날 = 2026-11-14.

- [ ] **Step 1: 에셋 대장 줄 커밋** — `docs(docs): 4단계 새 그림 에셋 대장 — 역할 아이콘·리드 의자·팻말·+N팀 판·소파 자세`
- [ ] **Step 2: 실패하는 테스트**
  - `role-icons.test.ts`: key가 정확히 위 8개, 모두 `validateSprite` 통과·7×7, 8개 `rows.join()`이 서로 다름, 어떤 줄에도 `J`·`R`·`G`·`V`가 없음, `ICON_SPRITES`의 어느 그림과도 rows가 같지 않음.
  - `office-sprites.test.ts`: `chair-lead` 20×13, `zone-sign` 64×10, `team-overflow` 22×12(팔레트·줄 길이 검증은 기존 "모든 가구" 테스트가 함).
  - `character-sprites.test.ts`: `POSE_FRAMES["sofa-rest"]`·`HEAD_OFFSETS["sofa-rest"]` 길이 같고 ≥ 1, 프레임 20×26; `MARK_SPRITES`에 `alert`·`role-crown`·`role-ring` 있음, key 수 = 6 + 8.
- [ ] **Step 3:** `pnpm --filter @agent-office/web test` → 새 테스트 실패 확인.
- [ ] **Step 4: 그림 그리기** — `pixel-grid.ts` 도우미(`rowsSprite`·`box` 등)와 `BASE_PALETTE` 글자만.
- [ ] **Step 5:** web test·typecheck·lint·build, `pnpm format:check` 통과.
- [ ] **Step 6: 커밋** — `feat(web): 4단계 새 그림 — 역할 아이콘 8개, 리드 의자, 팻말, +N팀 판, 소파 자세`

---

### Task 2: 사무실 480×288 배치·길·걷기 속도 (브랜치 B)

**Files:**
- Modify: `apps/web/src/lib/render/office-layout.ts`·`office-layout.test.ts`(크기·자리·칸·팻말 좌표만 남김), `path.ts`(`WAYPOINTS` import 경로), `pixi-renderer.ts`(`PLACEMENTS` import 경로), `character-machine.ts`(`WALK_TILES_PER_SEC` 4.5, `LOUNGE_SLOTS` → `REST_SLOTS[].point`), `seating.ts`(책상 수 = `DESKS.length`, 휴게 칸 = `REST_SLOTS`), `director-lifecycle.test.ts`, `scale.test.ts`, `overlay-anchor.test.ts`·`overlay-titlebar-avoid.test.ts`(320·192 숫자), `features/office/office-view.module.css`(`min-height` 288px 두 곳), `office-scene-resize.test.ts`
- Create: `apps/web/src/lib/render/office-paths.ts`·`office-paths.test.ts`(길 그래프와 그 테스트를 옮김), `office-placements.ts`·`office-placements.test.ts`(가구 배치와 그 테스트를 옮김)

**Interfaces:**
- Produces (`office-layout.ts`):
  - `OFFICE_WIDTH = 480`, `OFFICE_HEIGHT = 288`, `TILE = 16`, `ZONE_COUNT = 4`, `SEATS_PER_ZONE = 6`.
  - `ZONE_ORIGINS: readonly Point[]` = (84, 84)·(224, 84)·(84, 188)·(224, 188).
  - `interface Desk { id; seat; monitor; zone: number; head: boolean }`, `DESKS` 24개 — `id = zone × 6 + r × 3 + c`, 책상 왼쪽 위 = 구역 원점 + (40c, 52r), `seat` = 책상 + (20, 7), `monitor` = 책상 + (2, −5), `head` = (r, c) = (0, 0).
  - `ZONE_SIGNS: readonly Point[]`(구역 원점 + (8, 71)), `ZONE_OVERFLOWS: readonly Point[]`(구역 원점 + (84, 71)), `TEAM_OVERFLOW: Point` = (316, 10). 크기 상수 `SIGN_SIZE` 64×10 · `ZONE_OVERFLOW_SIZE` 24×10 · `TEAM_OVERFLOW_SIZE` 22×12.
  - `ZONE_SLOTS`: library x 17·33·49 @66, window x 116·170·252·300 @46(4칸), shredder x 30·44·58 @122, mailbox x 198·210·222 @46, meeting (404, 72)·(428, 72)·(404, 108)·(428, 108).
  - `interface RestSlot { readonly point: Point; readonly seat: "sofa" | "counter" }`, `REST_SLOTS` 4개 — 소파 x 396·416(y는 소파 그림에 맞춰 160~180), 카운터 (436, 190)·(452, 190). `LOUNGE_SLOTS`는 지운다.
  - `DOOR` = (350, 40).
- `office-paths.ts`: `export const WAYPOINTS: WaypointGraph` — 설계 §3.4 "걷기 길 그래프"의 점·줄 그대로(복도 y 66·122·174·226, 세로 통로 x 64·210·350, 회의 앞 y 108, 쉼 y 190, 위 줄 자리는 그 위 복도(66·174)에서·아래 줄은 122·226에서 내려감, 창가·우편 칸은 y 66에서·소파 칸은 y 190에서 올라감).
- `office-placements.ts`: `export const PLACEMENTS: readonly Placement[]` — 설계 §3.4 좌표 표. 머리 자리 의자는 `chair-lead`를 책상 + (10, −10)에, `zone-sign` 4개, `team-overflow` 1개(판은 늘 걸려 있고 글자는 Task 6이 N > 0일 때만). 빈 바닥 채우기는 빌더(지금 그림만).

- [ ] **Step 1: 실패하는 테스트**
  - `office-layout.test.ts`: `[OFFICE_WIDTH, OFFICE_HEIGHT, TILE]` = `[480, 288, 16]`; `DESKS.length` 24; `DESKS[0].seat` (104, 91), `DESKS[5].seat` (184, 143), `DESKS[6].seat` (244, 91), `DESKS[12].seat` (104, 195), `DESKS[23].seat` (324, 247); `DESKS[0].monitor` (86, 79); `head`인 id = `[0, 6, 12, 18]`; `ZONE_SIGNS[3]` (232, 259), `ZONE_OVERFLOWS[0]` (168, 155), `TEAM_OVERFLOW` (316, 10); `REST_SLOTS`의 `seat` = sofa·sofa·counter·counter; `ZONE_SLOTS.window` 4칸.
  - `office-paths.test.ts`: 모든 자리·구역 칸·쉼 칸·`DOOR`가 노드, 간선은 가로·세로뿐, 그래프가 이어짐, `findPath(DOOR, DESKS[18].seat)`가 빈 배열이 아님.
  - `office-placements.test.ts`: 모든 배치가 480×288 안, 이름이 `OFFICE_SPRITES`에 있음, `chair-lead`·`zone-sign` 각 4개, `team-overflow` 1개.
  - `scale.test.ts`: `fitDeviceScale(960, 576, 1)` → `{scale: 2, cssWidth: 960, cssHeight: 576}`; `(960, 576, 1.25)` → scale 2, css 768×460.8; `(480, 288, 1)` → 1; `(1440, 864, 1)` → 3; `(100, 100, 2)` → 1.
  - `director-lifecycle.test.ts`: "일곱 번째는 휴게" → **25번째**가 `REST_SLOTS[0].point`(임시 — Task 5에서 지움). 걷기 거리 검사는 상수를 따라간다.
  - 오버레이 작은 창 최대 폭: 배율 1 → `min(192, 480 × 0.3)` = 144.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현** — 좌표는 위 값 그대로. 설계 표의 "약"·"빌더가 맞춤"(소파 칸 y, 깔개, 가구 몇 px)만 그림에 맞춘다.
- [ ] **Step 4:** web test·typecheck·lint·build, format. 화면 확인(공통 절차) — 책상 24개·리드 의자·팻말 판·`+N팀` 판·회의실·휴게가 겹치지 않고, 창 버튼 띠가 `+N팀` 판(x 316~338)·문을 덮지 않는지.
- [ ] **Step 5: 커밋** — `feat(web): 사무실 480×288 — 팀 구역 4개 × 6자리, 새 길 그래프, 걷기 1.5배`

---

### Task 3: 역할 — 이름표 아이콘·글자 (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/render/role.ts`·`role.test.ts`, `apps/web/src/lib/render/overlay-tag.ts`(`overlay.ts`의 `Tag`·`TagState`·`makeTag`·`write`를 옮김 — `overlay.ts`가 이미 250줄)
- Modify: `director.ts`(`labelOf` → `roleOf`, 프레임 필드), `scene-plan.ts`·`scene-plan.test.ts`(`icons` → `marks`), `pixi-renderer.ts`(아이콘 고리를 `marks` 하나로 — 줄이 늘지 않게), `overlay.ts`·`overlay.test.ts`·`overlay-anchor.test.ts`·`overlay-titlebar-avoid.test.ts`, `director.test.ts`·`replay.test.ts`(이름표 기대값)

**Interfaces:**
- Consumes: `RoleIcon`, `MARK_SPRITES`(Task 1).
- Produces:
  - `role.ts`: `export interface Role { readonly icon: RoleIcon; readonly text: string }`, `export function roleOf(view: Pick<AgentView, "agentId" | "agentType">): Role` — 메인 → crown·"리드". 서브는 `agentType`을 소문자로 바꾸고 마지막 `:` 뒤만 보아 설계 §3.2 표에서 찾는다(`general-purpose` 구현, `reviewer`·`code-reviewer` 리뷰, `security` 보안, `explore` 탐색, `plan` 설계, `docs-writer` 문서). 그 밖은 `ring` + 원래 글의 마지막 `:` 뒤(대소문자 그대로). `null`이거나 `:` 뒤가 빈 글이면 `ring` + "서브에이전트".
  - `CharacterFrame`에 `roleIcon: RoleIcon`, `lead: boolean`(`agentId === null`), `updatedAt: number` 추가. `label` = `roleOf(...).text`.
  - `scene-plan.ts`: `ScenePlan.icons`를 `marks: readonly { frame: CharacterFrame; sprite: string; at: Point }[]`로 바꾼다 — 그릴 수 있는 모든 캐릭터의 역할 표시(sprite `role-<icon>`, `at` = `roleIconOrigin(f)` = (f.x − 10, f.y + 2))를 `items`의 캐릭터 순서로 먼저, 그 뒤 머리 위 아이콘(`iconOrigin` 그대로). 렌더러는 `MARK_SPRITES`를 한 번 굽고 `marks`만 돈다(캐릭터 텍스처를 못 구운 프레임의 표시는 건너뜀 — 지금 규칙).
  - `overlay.ts`: 이름표는 **왼쪽 정렬**, 기준점 x = `(f.x − 2) × 배율`, 위끝 = 지금처럼 발 + 1, `maxWidth` = `28 × 배율`, 배율 < 2면 숨김. 창 버튼 띠 피하기는 지금처럼(`footY`에 `{x, align: "start"}`·그 폭). `LABEL_MAX_WIDTH`는 `LABEL_MAX_LOGICAL = 28`로 바꾼다.

- [ ] **Step 1: 실패하는 테스트**
  - `role.test.ts`: `roleOf({agentId: null, agentType: null})` → `{icon: "crown", text: "리드"}`; `"general-purpose"` → hammer·구현; `"reviewer"`·`"Reviewer"`·`"code-reviewer"`·`"superpowers:code-reviewer"` → glasses·리뷰; `"security"` → shield·보안; `"Explore"` → compass·탐색; `"Plan"` → set-square·설계; `"docs-writer"` → book·문서; `"plugin:My-Agent"` → ring·"My-Agent"; `"chore"` → ring·"chore"; `null` → ring·"서브에이전트"; `"x:"` → ring·"서브에이전트".
  - `director.test.ts`: 이름표 `"m"` → "리드", `"m:r"`(reviewer) → "리뷰", `"m:x"`(null) → "서브에이전트"; 프레임 `roleIcon`·`lead`·`updatedAt`이 행 값을 따름.
  - `scene-plan.test.ts`: `DESKS[0].seat`에 앉은 프레임의 역할 표시 `at` = (94, 93)·sprite `role-crown`; 역할 표시가 모두 머리 아이콘보다 앞; `visible: false` 프레임은 표시 없음.
  - `overlay.test.ts`: 배율 2, x = 100 → 이름표 transform에 `196px`, `style.maxWidth` = `56px`, 정렬 클래스 start; 배율 1.5 → 이름표 `hidden`; `label: "<i>x</i>"` → `textContent` 그대로·자식 없음(S5).
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format. 화면 확인(공통 절차) — 앉은 캐릭터의 아이콘이 책상 앞판 안에 들고, 글자가 이웃 자리 아이콘을 덮지 않으며, 배율 1에서는 아이콘만.
- [ ] **Step 5: 커밋** — `feat(web): 이름표를 역할로 — 직접 그린 아이콘 + 짧은 글자, 작은 창은 아이콘만`

---

### Task 4: 팀 배정 순수 모듈 (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/render/team-key.ts`·`team-key.test.ts`, `zone-seating.ts`·`zone-seating.test.ts`, `team-seating.ts`·`team-seating.test.ts`

**Interfaces:**
- Consumes: `AgentView`·`Status`(shared), `ZONE_COUNT`·`SEATS_PER_ZONE`(Task 2).
- Produces:
  - `team-key.ts`: `export interface TeamKeys { readonly teamOf: ReadonlyMap<string, string>; readonly provisional: ReadonlySet<string> }`, `export const EMPTY_TEAM_KEYS: TeamKeys`, `export function resolveTeams(agents: readonly AgentView[], prev: TeamKeys): TeamKeys` — 설계 §3.1. key마다 처음 볼 때 팀을 정하고 사라질 때까지 유지. 메인 = 자기 `folder`. 서브 = 같은 `sessionId` 메인의 팀, 메인이 없으면 자기 `folder`로 임시(`provisional`). 그 세션 메인의 팀이 **처음 정해지는 호출**에서 그 세션의 임시 서브를 메인 팀으로 옮기고 `provisional`에서 뺀다 — 그 뒤 다시 바꾸지 않는다. 없는 key는 지운다.
  - `zone-seating.ts`: `export interface ZoneMember { readonly key: string; readonly lead: boolean; readonly status: Status; readonly updatedAt: number; readonly order: number; readonly waitingOrder: number }`(`order` = 처음 본 순서, `waitingOrder` = 기다림을 처음 본 순서, 기다림이 아니면 `Infinity`), `export function seatZone(members: readonly ZoneMember[], prev: ReadonlyMap<string, number>): ReadonlyMap<string, number>`(key → 자리 0~5, 없으면 숨김) — 설계 §3.6 "구역 안". 자리 0(머리)은 먼저 온 리드만(리드가 없으면 비움). 머리가 비면 다른 리드 중 먼저 온 사람이 옮긴다(멤버 자리였으면 그 자리가 빈다). 빈 멤버 자리(1~5)는 안 앉은 사람을 `order` 순으로. 그다음 숨은 waiting을 `waitingOrder` 순으로, 앉은 멤버(자리 1~5, waiting·failed 아님) 중 `updatedAt`이 가장 작은 사람(같으면 `order`가 큰 사람)과 바꾼다. 그런 사람이 없으면 숨김 그대로.
  - `team-seating.ts`:
    ```ts
    export type Seat =
      | { readonly kind: "desk"; readonly deskId: number }
      | { readonly kind: "hidden" };
    export interface ZoneSign {
      readonly name: string;
      readonly hidden: number;
      readonly hiddenWaiting: boolean;
    }
    export interface OfficeBoard {
      readonly zones: readonly (ZoneSign | null)[]; // 길이 ZONE_COUNT
      readonly hiddenTeams: number;
      readonly hiddenTeamsWaiting: boolean;
    }
    export interface TeamState {} // 필드는 빌더가 정한다 — 테스트는 아래 함수만 쓴다
    export const EMPTY_TEAM_STATE: TeamState;
    export function assignTeams(agents: readonly AgentView[], prev: TeamState): TeamState;
    export function seatOf(state: TeamState, key: string): Seat; // 모르는 key → hidden, deskId = 구역 × 6 + 자리
    export function boardOf(state: TeamState): OfficeBoard;
    ```
    `assignTeams` 순서: `resolveTeams` → 빈 구역(낮은 번호부터)을 안 앉은 팀 중 (급함 큰 순, 팀을 처음 본 순)으로 채움 → 바꾸기 검사(설계 §3.6 의사코드 그대로: 숨은 급함 2 팀을 기다림을 처음 본 순으로, V = 보이는 급함 0 팀 중 `마지막` 최소·같으면 늦게 온 팀, V가 없으면 멈춤) → 보이는 팀마다 `seatZone`. 밀려난 팀은 모든 key가 숨김. 급함·마지막은 설계 정의 그대로. 순수 — 시간·난수를 쓰지 않는다.

- [ ] **Step 1: 실패하는 테스트**
  - `team-key`: 메인 folder "a" → "a"; 메인 "a"가 있는 세션의 서브(folder "web") → "a"; 서브만 먼저(folder "web") → "web"·provisional → 다음 호출에 메인 "a" → 서브 "a"·provisional 아님 → 메인 행 folder가 "b"로 바뀌어도 둘 다 "a" → 메인이 사라져도 서브 "a"; 다른 세션 메인이 같은 folder → 같은 팀; 사라졌다 다시 온 key는 새로 정함. (Review Focus 2)
  - `zone-seating`: 리드 L1·L2, 서브 S1~S5(이 순서) → L1 0, L2 1, S1~S4 2~5, S5 숨김; 서브만 → 자리 0 비고 1~5; 서브가 리드보다 먼저 와도 리드가 0; L1이 빠지면 L2가 0으로 옮기고 빈 1에 S5; 숨은 S5가 waiting → 앉은 멤버 중 가장 오래 조용한 사람과 바꿈(같으면 늦게 온 쪽), 머리 L1은 안 바뀜; 앉은 멤버가 모두 waiting·failed → S5 숨김 유지; 상태만 바뀐 같은 목록 → 이전 자리 그대로.
  - `team-seating`: 팀 4개 → 구역 0~3을 온 순서로, 5번째 팀 숨김·`hiddenTeams` 1; 한 팀이 모두 빠지면 숨은 팀 중 failed 팀이 더 먼저 온 idle 팀보다 먼저 앉음; 숨은 팀 waiting → 급함 0 팀 중 `마지막`이 가장 작은 팀과 바뀜(같으면 늦게 온 팀), 밀린 팀 key 전부 `seatOf` hidden; 바뀌어 들어온 팀이 기다림을 끝내도 그대로; **같은 입력을 100번** 넣어도, 순서만 바꿔 넣어도 `seatOf`·`boardOf`가 그대로(Review Focus 1); 숨은 팀이 failed뿐이면 안 바뀜; 보이는 팀이 모두 급함 ≥ 1 → 안 바뀌고 `hiddenTeamsWaiting` true; 숨은 waiting 팀 둘·V 하나 → 먼저 기다린 팀이 들어감; 구역 1의 머리 리드 `seatOf` → `{kind: "desk", deskId: 6}`; 모르는 key → hidden; 7명 팀(숨은 1명 waiting, 앉은 멤버 모두 waiting) → `zones[0]` = `{name: "a", hidden: 1, hiddenWaiting: true}`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint, format.
- [ ] **Step 5: 커밋** — `feat(web): 팀 배정 — 프로젝트별 구역, 숨은 기다림만 자리를 바꾸는 히스테리시스, 구역 안 리드 머리 자리`

---

### Task 5: 감독에 팀 배정 연결·숨기면 문으로 (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/render/zone-slots.ts`·`zone-slots.test.ts`(`seating.ts`의 `ZoneSlots`·`createZoneSlots`를 그대로 옮김), `apps/web/src/lib/render/replay-teams.test.ts`, `apps/web/src/lib/render/director-teams.test.ts`
- Delete: `apps/web/src/lib/render/seating.ts`·`seating.test.ts`(책상·휴게 배정은 `team-seating`이 대신)
- Modify: `character-machine.ts`(`Stage`, `hideAtDoor`, 숨은 동안 멈춤), `director.ts`(팀 상태·`board()`), `director-lifecycle.test.ts`(휴게 테스트 지움)

**Interfaces:**
- Consumes: `assignTeams`·`seatOf`·`boardOf`·`Seat`·`OfficeBoard`·`EMPTY_TEAM_STATE`(Task 4).
- Produces:
  - `character-machine.ts`: `Stage = { readonly seatOf: (key: string) => Seat; readonly zones: ZoneSlots; readonly reducedMotion: boolean }`. `export function hideAtDoor(c: Character, stage: Stage): void` — 구역 칸을 놓고, `at` = `DOOR`, `path` = [], `phase` = `"entering"`, `justEntered` = true, `guide` = false, `pending`이 있으면 `target`으로 올리고 비움, `since` = null. 자리가 hidden인 동안 `step`은 단계를 바꾸지 않는다(`entering` 그대로, 문 위치) — 다시 보이면 다음 tick에 바로 문에서 걷는다. 첫 스냅샷(`placeAtDestination`)에서 hidden이면 같은 상태(`entering`, `DOOR`)로 둔다.
  - `director.ts`: `Director`에 `board(): OfficeBoard` 추가(마지막 `setAgents` 결과, 처음엔 `{zones: [null, null, null, null], hiddenTeams: 0, hiddenTeamsWaiting: false}`). `setAgents` 순서: 빠진 key 내보내기(이전 상태에서 hidden이면 바로 지움, 아니면 `startLeaving`) → `assignTeams` → 이전 desk였다가 hidden이 된 캐릭터마다 `hideAtDoor` → 새 key `admit`·있는 key `receive`·나가던 key `rejoin`. 프레임 `deskId`·`visible`·`monitor`는 `seatOf` 기준(지금 규칙). `poseOf`의 휴게 칸 분기는 지운다.

- [ ] **Step 1: 실패하는 테스트**
  - `director-teams.test.ts`: 같은 folder 25명 → 보이는 프레임 6개, `board().zones[0]` = `{name: "app", hidden: 19, hiddenWaiting: false}`; 팀 5개 → 5번째 팀 프레임 `visible: false`, `board().hiddenTeams` 1; 보이던 key가 사라질 때 hidden이었으면 그 틱에 프레임에서 빠짐.
  - Review Focus 5: 가장 조용한 팀 A의 멤버가 자료실로 걷는 중(activity `search`)일 때 숨은 팀 E가 waiting → 그 setAgents 직후 첫 tick에 A의 모든 프레임 `visible: false`; E의 새 멤버가 `search`면 `ZONE_SLOTS.library[0]`에 선다(칸이 풀림); 그 뒤 다른 팀이 모두 빠져 A가 다시 보이면 첫 프레임은 `DOOR`, 몇 tick 뒤 `isWalking`, A의 waiting 멤버는 걷는 동안 `icon` `"alert"`·`monitor` `"alert"`; `reducedMotion: true`면 다시 보인 첫 tick에 자기 자리.
  - `replay-teams.test.ts`(`replay-kit` 사용, 가짜 시계): s1·s2 메인(folder `agent-office`, branch 다름) → s1:a1 `general-purpose`, s1:a2 `superpowers:code-reviewer`, s2:a3 `Explore` → s3 메인 folder `other-app` → s4:a9(folder `web`, 메인보다 먼저) → s4 메인 folder `third-app`. 끝에서: s1이 `DESKS[0].seat`·이름표 "리드", s2·a1·a2·a3가 구역 0 멤버 자리·이름표 리드·구현·리뷰·탐색, s3가 `DESKS[6].seat`, s4가 `DESKS[12].seat`, s4:a9가 `DESKS[13].seat`(임시 팀 `web`이 비어 구역 2가 `third-app`으로). (Review Focus 2)
  - `zone-slots.test.ts`: 옮긴 기존 테스트 그대로 통과.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format. `waiting-title` 테스트가 그대로 통과(탭 제목은 숨은 캐릭터까지 셈 — 바꾸지 않음). 화면 확인(공통 절차) — 지금 데모(폴더 6개)가 구역 4개에 나뉘고 둘이 안 보이는지.
- [ ] **Step 5: 커밋** — `feat(web): 감독이 팀 구역에 앉힘 — 밀려난 팀은 통째로 숨고 다시 보이면 문에서`

---

### Task 6: 팻말·`+N`·`+N팀` DOM (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/render/overlay-signs.ts`·`overlay-signs.test.ts`
- Modify: `overlay.module.css`(`.sign`·`.count`), `features/office/office-scene.ts`(만들기·tick·resize·`setForbidden`·정리), `office-scene.test.ts`

**Interfaces:**
- Consumes: `OfficeBoard`(Task 4), `director.board()`(Task 5), `ZONE_SIGNS`·`ZONE_OVERFLOWS`·`TEAM_OVERFLOW`·크기 상수(Task 2), `makeTag`·`write`(Task 3 `overlay-tag.ts`), `avoidTitlebarOverlay`·`Rect`.
- Produces: `export interface SignOverlay { update(board: OfficeBoard, scale: number): void; setForbidden(rect: Rect | null): void; destroy(): void }`, `export function createSignOverlay(container: HTMLElement): SignOverlay`.
  - 요소: 구역마다 `data-part="sign"`·`data-part="zone-overflow"`(+ `data-zone="0..3"`), 하나 `data-part="team-overflow"`. 모두 `textContent`만.
  - 팻말: 왼쪽 위 = `((ZONE_SIGNS[z].x + 2) × 배율, ZONE_SIGNS[z].y × 배율)`, 한 줄 말줄임, `maxWidth` = `(64 − 4) × 배율`, 구역이 null이면 숨김. 배율 < 2여도 보임.
  - `+N`: `ZONE_OVERFLOWS[z]` 칸 가운데, 글 `+N` / 기다림이면 `!+N`, N = 0이면 숨김. `+N팀`: `TEAM_OVERFLOW` 판 가운데, 글 `+N팀` / `!+N팀`, N = 0이면 숨김. 기다림이면 클래스 `waiting`(기존 노랑 규칙 재사용).
  - 셋 다 상자를 `avoidTitlebarOverlay`에 통과시킨다. 같은 값이면 DOM에 다시 쓰지 않는다.
  - 글꼴 크기·안쪽 여백은 빌더(1배에서 영문 약 10자, 두 글자 역할 조건과 무관).
  - `office-scene.ts`: 매 tick `signs.update(director.board(), scale)`, resize·창 버튼 띠 변화 때 같이.

- [ ] **Step 1: 실패하는 테스트**
  - `board.zones[0]` = `{name: "<b>x</b>", hidden: 2, hiddenWaiting: true}` → 팻말 `textContent` `"<b>x</b>"`·자식 없음, `+N` 글 `"!+2"`·클래스 `waiting`; `hidden: 0` → `+N` 숨김; `zones[1]` null → 그 팻말 숨김; `hiddenTeams: 3, hiddenTeamsWaiting: false` → `"+3팀"`·`waiting` 없음, true → `"!+3팀"`·`waiting`; 배율 1 → 팻말 보임·`maxWidth` `60px`; 배율 2 → `120px`, transform에 `188px`(= (84 + 8 + 2) × 2); `setForbidden`이 `+N팀` 상자를 덮으면 그 아래로 내려감; 같은 board로 두 번 update → MutationObserver 기록 0.
  - `office-scene.test.ts`: 폴더 5개 스토어 → `[data-part="team-overflow"]`가 보이고 글 `"+1팀"`.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format. 화면 확인(공통 절차) — 팻말 글자가 판 안에 들고 배율 1에서도 읽히는지, `+2팀`이 창 버튼 띠 밖인지.
- [ ] **Step 5: 커밋** — `feat(web): 팀 팻말과 넘침 표시 — +N·+N팀, 숨은 쪽 기다림이면 노랑과 !`

---

### Task 7: 차례가 끝난 리드의 소파 쉼 (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/render/rest.ts`·`rest.test.ts`, `apps/web/src/lib/render/director-rest.test.ts`
- Modify: `character-machine.ts`(`Stage.rest`, 목적지, `hideAtDoor`·`startLeaving`이 쉼 칸도 놓음), `director.ts`(벽시계, 쉼 동기화, 쉼 자세)

**Interfaces:**
- Consumes: `REST_SLOTS`(Task 2), `"sofa-rest"`(Task 1).
- Produces:
  - `rest.ts`: `export const REST_AFTER_MS = 600_000`, `export function wantsRest(view: AgentView, wallNow: number): boolean`(메인이고 `done`·`idle`이고 `wallNow − updatedAt ≥ REST_AFTER_MS` — `updatedAt`이 미래면 false), `export interface RestSlots { sync(wanting: readonly string[]): void; slotOf(key: string): number | null; release(key: string): void }`, `export function createRestSlots(count: number): RestSlots` — `sync`는 목록에 없는 key의 칸을 놓고, 칸 없는 key에 목록 순서대로 가장 낮은 빈 칸을 준다(다 차면 null).
  - `Stage`에 `readonly rest: RestSlots`. 목적지 순서: 나가는 중 → `DOOR`, hidden → 멈춤, 안내 → 회의실, 구역 활동 → 구역 칸, **쉼 칸이 있으면 → `REST_SLOTS[slot].point`**, 그 밖 → 자기 책상.
  - `createDirector(options: { now: number; reducedMotion: boolean; wallClock?: () => number })` — 기본 `Date.now`. 쉬기 판단에만 쓰고 그리기 시각(`now`·`tick(now)`)과 섞지 않는다. 쉼 동기화(`rest.sync`, 보이는 자리·나가는 중 아님·`wantsRest(c.pending ?? 새 행)`인 key를 처음 본 순서로)는 `setAgents`에서 **`receive` 전에** 한 번(그래야 쉬다 기다림이 600ms 기다리지 않고 바로 걷는다), 매 `tick`에 한 번.
  - 자세: `showing`이고 자기 쉼 칸 위면 소파 칸 `"sofa-rest"`, 카운터 칸 `"stand"`. 쉼 칸이 다 차면 그 리드는 자기 책상에서 지금 자세.

- [ ] **Step 1: 실패하는 테스트**
  - `rest.test.ts`: `done`·`updatedAt = wall − 600_000` → true, `− 599_999` → false; `idle` → true; `working`·`waiting`·`failed` → false; 서브 → false; `updatedAt = wall + 5000` → false(Review Focus 4). `createRestSlots(4)`: 5명 → 칸 0~3·다섯째 null; 셋째를 빼고 sync → 칸 2가 다섯째에게; 이미 받은 칸은 순서가 바뀌어도 그대로.
  - `director-rest.test.ts`(`wallClock`을 주입, `tick`의 `now`는 따로): 리드 `done` → 벽시계 10분 뒤 → `REST_SLOTS[0].point`에 도착·`pose` `"sofa-rest"`; 새 행(`updatedAt` = 벽시계) → `DESKS[0].seat`로 돌아옴; 쉬는 중 `waiting` → **다음 tick에** `isWalking`·`icon` `"alert"`·`monitor` `"alert"`이고 결국 자기 책상; 같은 프로젝트 리드 5명이 모두 쉬려 함 → 4명이 쉼 칸(카운터 칸은 `"stand"`), 다섯째는 자기 책상; 쉬던 리드의 팀이 밀려남 → 그 칸이 풀려 다른 리드가 씀(Review Focus 5); 벽시계를 안 움직이고 `tick(now)`만 1시간 넘겨도 쉬지 않음.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format. 화면 확인(공통 절차) — 지금 데모의 `updatedAt: 0`인 끝남 리드가 소파에 앉는 모습(데모 시각은 Task 9에서 고침), 소파 자세가 소파 그림과 맞는지.
- [ ] **Step 5: 커밋** — `feat(web): 차례가 끝난 리드는 10분 뒤 소파에서 쉼 — 새 이벤트나 기다림이면 자기 자리로`

---

### Task 8: 말풍선 겹침 피하기 (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/render/bubble-layout.ts`·`bubble-layout.test.ts`, `text-measure.ts`·`text-measure.test.ts`, `overlay-bubbles.test.ts`
- Modify: `overlay.ts`(모아서 배치한 뒤 쓰기), `overlay-titlebar.ts`(`BUBBLE_BOX_HEIGHT` export)

**Interfaces:**
- Consumes: `anchor`·`TAIL_INSET`·`Anchor`, `boxFromAnchor`·`BUBBLE_BOX_HEIGHT`, 프레임 `lead`·`updatedAt`(Task 3).
- Produces:
  - `bubble-layout.ts`: `export function bubbleRank(status: Status, lead: boolean): number`(waiting 0, failed 1, 리드 working 2, 멤버 working 3, 그 밖 4), `export interface BubbleRequest { readonly key: string; readonly rank: number; readonly updatedAt: number; readonly x: number; readonly head: number; readonly width: number }`(CSS px: `x` = 주인 x, `head` = 띠 피하기 전 말풍선 아래끝, `width` = 잰 폭을 최대 폭으로 자른 값), `export interface BubblePlacement { readonly anchor: Anchor; readonly head: number }`, `export function layoutBubbles(requests: readonly BubbleRequest[], options: { officeWidth: number; maxWidth: number; shownBefore: ReadonlySet<string>; avoid: (at: Anchor, width: number, rawHead: number) => number }): ReadonlyMap<string, BubblePlacement>`(없는 key = 숨김).
    - 순서: `rank` 작은 순 → `shownBefore`에 있는 것 먼저 → `updatedAt` 큰 순 → `key`.
    - 후보: ① `anchor(x, maxWidth, officeWidth)` ② `{x: max(0, x − TAIL_INSET), align: "start"}` ③ `{x: min(officeWidth, x + TAIL_INSET), align: "end"}`. 상자 = `boxFromAnchor(at, width, avoid(at, width, head) − BUBBLE_BOX_HEIGHT, BUBBLE_BOX_HEIGHT)`. 상자가 `[0, officeWidth]` 밖이면 그 후보는 버림. 놓인 상자와 안 겹치는 첫 후보를 쓰고, 없으면 waiting은 ① 자리, 그 밖은 숨김.
  - `text-measure.ts`: `export function createTextMeasurer(raw: (text: string, status: Status) => number, limit = 512): (text: string, status: Status) => number`(같은 글·상태는 한 번만 잼, 항목이 `limit`를 넘으면 비움), `export function offscreenMeasure(): (text: string, status: Status) => number` — `OffscreenCanvas` 2d로 `.bubble` 글꼴(12px system-ui, waiting은 bold)을 재고 안쪽 여백 12 + 테두리(waiting·failed·done 2×2, 그 밖 1×2)를 더함. `OffscreenCanvas`가 없으면(jsdom) `글자 수 × 12 + 16`.
  - `overlay.ts`: `createOverlay(container: HTMLElement, options?: { measure?: (text: string, status: Status) => number })` — 기본 `createTextMeasurer(offscreenMeasure())`. `update`는 먼저 보일 말풍선(작은 창 규칙 적용 뒤)을 모아 `layoutBubbles`로 배치하고 쓴다. 지난 update에 보이던 key 집합을 `shownBefore`로 넘긴다. 꼬리는 늘 주인 x.

- [ ] **Step 1: 실패하는 테스트**
  - `bubble-layout.test.ts`(officeWidth 960, maxWidth 192, width 150, `avoid`는 그대로 돌려줌): `bubbleRank` 다섯 값; 같은 순위 x 200(최신)·290 → 첫째 ① 가운데, 둘째 ②(start, x 278); x 300(최신)·210 → 둘째 ③(end, x 222); x 200·260 → 둘째 숨김; waiting 둘이 같은 x 300 → 둘 다 있음(둘째는 ① 자리); 같은 순위·같은 시각에서 `shownBefore`인 쪽이 남음, `shownBefore`가 `updatedAt`보다 먼저; x 5의 ③ 후보는 버려짐; `avoid`가 아래로 민 상자끼리 겹치면 겹침으로 셈.
  - `text-measure.test.ts`: 같은 (글, 상태) 10번 → `raw` 1번; 상태가 다르면 따로; `limit` 2에서 셋째 글 → 비우고 다시 잼.
  - `overlay-bubbles.test.ts`(`measure` 주입): 같은 프레임으로 update 10번 → `measure`는 글 수만큼만 불림; 배율 2, 이웃(x 100·104) 둘 다 working → 말풍선 하나 숨김; waiting과 working이 같은 자리 → waiting 보임·working 숨김; 배율 1 → working은 후보에도 안 들어가 waiting이 ① 자리.
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** web test·typecheck·lint·build, format. 화면 확인(공통 절차) — 이웃 말풍선이 겹치지 않고, 줄곧 같은 쪽에 있어 깜빡이지 않는지(`?demo=cycle` 몇 초).
- [ ] **Step 5: 커밋** — `feat(web): 말풍선 겹침 피하기 — 순위대로 놓고 가운데·오른쪽·왼쪽을 차례로, 기다림은 숨기지 않음`

---

### Task 9: 데모 — 팀 장면 (브랜치 B)

**Files:**
- Create: `apps/web/src/lib/office/demo-all.ts`, `demo-cycle.ts`, `apps/web/src/lib/render/demo-teams.test.ts`
- Modify: `apps/web/src/lib/office/demo-store.ts`·`demo-store.test.ts`

**Interfaces:**
- Produces: `demoAll(now: number): readonly AgentView[]`, `demoCycleAt(index: number, now: number): readonly AgentView[]`, `DEMO_CYCLE_LENGTH = 14`, `createDemoStore(mode, options?: { schedule?; periodMs?; now?: () => number })` — `now` 기본 `Date.now`, 기본 주기 **8000ms**(걷기 1.5배로 가장 먼 활동 칸까지 약 6.7초 + 표시 600ms). `DEMO_ALL`·`DEMO_CYCLE` 상수는 지운다(`updatedAt`이 지금 시각 기준이어야 해서).
- `demoAll` 조건(설계 §6): 팀 6개(보이는 4 + 숨은 2, 숨은 하나가 waiting → `!+2팀`), 보이는 팀 넷 모두 급함 ≥ 1, 한 구역은 리드 둘 + 서브 다섯 → `+1`, 보이는 캐릭터의 역할 아이콘이 8종 모두(모르는 `agentType` 하나 포함), 한 리드는 `done`·`updatedAt = now − 11분`이라 소파에서 쉬고 그 팀에 waiting 멤버, 2단계 상태(waiting·done·failed·working의 edit·read·execute·search·fetch·delete·send·delegate)가 모두 어딘가에 있음. 그 밖 `updatedAt`은 `now` 1분 안. 끝남 말풍선은 "다 했어요, 다음은?".
- `demoCycleAt`: 지금의 메인 14가지 순환(같은 순서·`cycle-demo` 팀)에 팀 장면을 더한다. index 0~13 대본:
  - 늘 있음: `team-b`(리드 + 서브 여섯 → 한 명 숨음), `team-c` 리드, `team-d` 리드(working), 숨은 다섯째 팀 `team-e`.
  - index 2~4: `team-b`의 숨은 서브가 waiting → 가장 조용한 멤버와 바뀜.
  - index 4~9: `team-c` 리드 `done`·`updatedAt = now − 11분` → 소파로.
  - index 7~9: `team-e` waiting → 가장 조용한 `team-c`와 바뀜(쉬던 리드까지 함께 빠짐).
  - index 10~11: `team-d` 리드 `done`·11분 전 → 소파, index 12: 새 행(working, `now`) → 자리로.
  - 두 번째 바퀴부터는 배정이 첫 바퀴와 달라도 된다(히스테리시스). 스크린숏은 첫 바퀴.

- [ ] **Step 1: 실패하는 테스트**
  - `demo-teams.test.ts`(감독 + `wallClock = () => T`, `demoAll(T)`를 넣고 자리 잡을 때까지 tick): `board().zones` 넷 다 있음, 한 구역 `hidden` 1, `hiddenTeams` 2·`hiddenTeamsWaiting` true; 보이는 프레임의 `roleIcon` 8종; `pose` `"sofa-rest"`인 프레임 하나; 보이는 팀마다 waiting이나 failed가 있음; `"sofa-rest"`가 아닌 리드는 모두 자기 책상(Review Focus 4 — 모든 리드가 쉬러 가지 않음).
  - 같은 파일, cycle: `demoCycleAt(i, T + i × 8000)`을 차례로 넣고 벽시계도 같이 움직임 → index 4 끝에 `team-b`의 숨었던 서브가 보임; index 6 끝에 `team-c` 리드가 쉼 칸; index 9 끝에 `team-c`의 구역 팻말이 `team-e`이고 `team-c` 리드 프레임 `visible: false`; index 12 끝에 `team-d` 리드가 자기 책상.
  - `demo-store.test.ts`: 메인 순환 14가지가 예전 순서 그대로; 기본 주기 8000; `now` 주입 → `updatedAt`이 그 기준; 구독 없으면 타이머 없음(기존).
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현** — 파일마다 250줄 이하(대본 표는 기존처럼 `// prettier-ignore` 자리값 배열).
- [ ] **Step 4:** web test·typecheck·lint·build, format. 화면 확인(공통 절차) — `?demo=all`을 배율 1·2·3·125%·150%로, `?demo=cycle`은 2단계 방식(이전 틱과 바뀐 상태를 감지해 찍기)으로 대본의 장면마다. 이 스크린숏들이 ★② 화면 자료가 된다.
- [ ] **Step 5: 커밋** — `feat(web): 데모에 팀 장면 — 구역 넷·+1·!+2팀·소파, 순환에 바꾸기와 쉬기`

---

### Task 10: 서버 — 프로젝트 이름·끝남 문구 (브랜치 A)

**Files:**
- Create: `apps/server/src/project-name.ts`·`project-name.test.ts`
- Modify: `apps/server/src/git-branch.ts`·`git-branch.test.ts`(`.git` 찾기를 내보냄), `state.ts`(`folderName` → `projectOf`, `BUBBLE.done`), `state.test.ts`(끝남 문구 기대값만), `server.ts`(`projectOf` 넘기기)

**Interfaces:**
- Produces:
  - `git-branch.ts`: `export interface GitLocation { readonly dir: string; readonly gitDir: string }`(`dir` = `.git`이 있는 폴더, `gitDir` = `.git` 폴더 또는 `gitdir:` 대상의 절대 경로), `export function locateGit(cwd: string): GitLocation | null` — 지금 `findHeadPath`의 위로 찾기를 그대로 옮긴 것. `readGitBranch`는 `join(gitDir, "HEAD")`를 읽도록 바꾸되 동작은 같다.
  - `project-name.ts`:
    - `export function worktreeRepoName(cwd: string): string | null` — 경로 조각(`/`·`\` 모두 구분자)에서 `.claude` 다음이 `worktrees`이고 그 뒤에 조각이 하나 이상 있는 **마지막** 자리를 찾아(대소문자 무시) `.claude` 바로 앞 조각. 없으면 null.
    - `export function repoNameAt(cwd: string): string | null` — `locateGit(cwd)`가 null이면 null. `gitDir`이 `<X>/.git/worktrees/<이름>` 꼴(구분자 섞임 허용, `.git` 대소문자 무시)이면 `<X>`의 마지막 조각, 아니면 `dir`의 마지막 조각.
    - `export function projectNameOf(cwd: string, repoName: (cwd: string) => string | null): string` = `redactAndTruncate(worktreeRepoName(cwd) ?? repoName(cwd) ?? 마지막 조각(cwd))` — 설계 §3.1 ①②③ 순서.
  - `state.ts`: `createOfficeState(deps: { branchOf(cwd: string): string | null; projectOf?(cwd: string): string })` — `projectOf`가 없으면 `(cwd) => projectNameOf(cwd, () => null)`(파일을 안 읽음 — 기존 테스트가 그대로 돈다). `folder: projectOf(cwd)`. `BUBBLE.done` = `"다 했어요, 다음은?"`(`Stop`·`idle_prompt` 둘 다 이 상수).
  - `server.ts`: 상태를 만들 때 `const repoName = createBranchReader(repoNameAt)`를 **한 번** 만들고 `projectOf: (cwd) => projectNameOf(cwd, repoName)`을 넘긴다 — 브랜치와 같은 30초 캐시 판을 다시 쓴다(새 캐시 코드 없음). 화면 행마다 `.git`을 다시 읽지 않는다.

- [ ] **Step 1: 실패하는 테스트**
  - `projectNameOf`: `"C:\\w\\agent-office\\.claude\\worktrees\\stage-4"`(repoName는 "x"를 돌려줌) → `"agent-office"`(①이 ②보다 먼저); `"/home/u/repo/.claude/worktrees/wt/apps/web"` → `"repo"`; `"C:\\r\\.Claude\\Worktrees\\a"` → `"r"`; `"/r/.claude/worktrees"`(뒤 조각 없음 — ①이 아님)·repoName `"r"` → `"r"`; `"/r/apps/web"`·repoName `"r"` → `"r"`; `"/r/apps/web/"`·null → `"web"`(끝 구분자); repoName이 비밀값 꼴(redact 테스트의 토큰 예 하나)을 돌려주면 결과에 원문이 없음.
  - `repoNameAt`(임시 폴더): 보통 `.git` 폴더 → 루트 이름; 하위 폴더 cwd → 루트 이름; worktree `.git` 파일 `gitdir: <X>/.git/worktrees/wt`(`/`로, 그리고 `\`로) → `<X>` 이름; superpowers 꼴 `<X>/.worktrees/feat`에 같은 `.git` 파일 → `<X>` 이름; 서브모듈 꼴 `gitdir: ../.git/modules/sub` → `.git` 파일이 있는 폴더 이름(`modules`·`sub`가 아님); git 없음 → null. (Review Focus 3)
  - `git-branch.test.ts`: 기존 브랜치 테스트 그대로 통과 + `locateGit` 일반·worktree·없음.
  - `state.test.ts`: `Stop`·`Notification(idle_prompt)` 뒤 말풍선 `"다 했어요, 다음은?"`; `projectOf`를 주입하면 `folder`가 그 값; 주입 없이 cwd `/w/repo/.claude/worktrees/a` → `folder` `"repo"`.
- [ ] **Step 2:** `pnpm --filter @agent-office/server test` → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** server test·typecheck·lint, `pnpm format:check`. 서버는 띄우지 않는다(4280은 설치된 앱).
- [ ] **Step 5: 커밋** — `feat(server): 폴더 대신 프로젝트 이름 — worktree·하위 폴더를 저장소로 묶음, 끝남 말풍선 "다 했어요, 다음은?"`

---

### Task 11: 데스크톱 — 기본·최소 창 크기 (브랜치 C, B 위)

**Files:**
- Modify: `apps/desktop/src/main/window-state.ts`(상수·주석), `window-state.test.ts`, `window.test.ts`(숫자가 있으면); `window-scale-seam.test.ts`는 그대로(새 web 상수로 통과해야 함)

**Interfaces:**
- Produces: `DEFAULT_DEVICE_SIZE` = `{ width: 960, height: 576 }`(기기 픽셀, 480×288 사무실의 2배), `MIN_SIZE` = `{ width: 480, height: 288 }`. `restoreBounds`·`atLeastMin` 로직은 그대로.

- [ ] **Step 1: 실패하는 테스트** — `window-state.test.ts`: 상수 두 값; 배율 1 기본 = 960×576, 위치 (1920 − 960 − 16, 1040 − 576 − 16); `sizeAt(1.25)` → 768×461, `sizeAt(1.5)` → 640×384, `sizeAt(2.5)` → 480×288; 3단계 최소였던 저장값 320×192 → 같은 x·y에 480×288; 3단계 기본 640×384 저장값은 그대로 640×384. 이음새 테스트(배율 1·1.25·1.5·1.75·2 → `fitDeviceScale(...).scale` 2)는 B의 480×288 위에서 통과.
- [ ] **Step 2:** `pnpm --filter @agent-office/desktop test` → 실패 확인.
- [ ] **Step 3: 구현** — 숫자를 복사해 두는 방식 그대로(main 번들에 web 코드를 넣지 않음).
- [ ] **Step 4:** desktop test·typecheck·lint·build, 그리고 **전체 검사** `pnpm format:check && pnpm turbo run typecheck lint test build`(B가 들어 있어 이제 모두 통과해야 한다).
- [ ] **Step 5: 커밋** — `feat(desktop): 기본 창 기기 픽셀 960×576·최소 480×288 — 넓어진 사무실의 2배·1배`

---

### Task 12: 설치판 확인 (컨트롤러)

- [ ] **Step 1:** A와 C(B 포함)를 합친 확인용 worktree(커밋하지 않음)에서 `pnpm format:check && pnpm turbo run typecheck lint test build --force` 3회 연속.
- [ ] **Step 2: 설치 파일** — 필요하면 `pnpm --filter @agent-office/desktop exec install-electron` 뒤 `pnpm --filter @agent-office/desktop dist`. 설치된 3단계 앱을 끝내고(4280 비었는지 확인) 새 설치 파일로 설치·실행.
- [ ] **Step 3: 완료 기준** — 설치된 hook 그대로, 실제 Claude Code 세션으로:
  1. 이 저장소 `.claude/worktrees/` 세션 둘 → 같은 구역, 팻말 `agent-office`, 둘 다 리드, 먼저 온 세션이 머리 자리.
  2. 그 세션들이 부른 서브에이전트(구현·리뷰 등) → 같은 구역에 맞는 역할 이름표.
  3. 다른 폴더 세션 하나 더 → 다른 구역.
  4. 승인 대기 → 숨은 팀·팀원이어도 화면에 나오거나, 나올 수 없으면 `!+N`·`!+N팀` 노랑.
  - 창 기본 크기가 기기 픽셀 2배인지(가능하면 125%·150% — 시스템 설정을 바꾸지 않고 확인할 수 없으면 Task 9의 브라우저 `deviceScaleFactor` 결과로 대신하고 그렇게 적는다). 저장된 3단계 창 크기가 새 최소보다 작으면 올라오는지. 화면 캡처 권한이 막히면 3단계처럼 사용자 눈으로 확인받는다.
- [ ] **Step 4:** 확인용 세션·앱 정리, 포트 비었는지.

### 마무리

Task마다 `reviewer`(항상) + `security`(Task 3·6·8 — 말풍선·이름표·팻말 DOM 표시, Task 10 — 이벤트 처리·`.git` 읽기, Task 11 — 저장된 창 설정 복원) → 최종 전체 리뷰(가장 성능 좋은 모델) → impeccable로 Task 9 스크린숏 점검 → ★② 한 번(스크린숏·리뷰 요약·정한 것) → A `--ff-only`·push → C rebase main·`--ff-only`(B 포함)·push → worktree·브랜치 삭제 → `docs-writer`: 로드맵 4단계 완료, PRD("같은 세션은 같은 팀 자리"·"이름표에 세션과 종류" → 프로젝트별 팀·역할 이름표), 3단계 설계 기록의 기본 창 크기, 프론트엔드 규칙(480×288, 걷기 초당 4.5타일, 팀 배정·히스테리시스, 역할 이름표, 쉬기 10분, 말풍선 겹침 피하기, 팻말·`+N`), 백엔드 규칙(`folder` = 프로젝트 이름, 끝남 문구), 테스트 전략 4단계, 보안 규칙 S5 대상(팻말·역할 글자) — 사용자 확인 뒤.
