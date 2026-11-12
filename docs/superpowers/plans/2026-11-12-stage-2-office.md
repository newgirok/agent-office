# 2단계 사무실 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 글 목록 대신 직접 그린 픽셀아트 사무실에서 에이전트 캐릭터가 PRD의 상태·활동대로 움직이고 말풍선을 띄운다.

**Architecture:** 그림은 코드 속 픽셀 배열(+팔레트)로 정의해 RGBA로 굽는다. 순수 로직(모습 표 → 자리·배정·경로 → 캐릭터 감독(director))이 시각별 `CharacterFrame[]`을 만들고, PixiJS 렌더러는 그것을 그리기만 하며, 말풍선·이름표는 DOM 오버레이가 `textContent`로 붙인다. 루프는 Pixi ticker 하나(12fps, 안 보이면 멈춤).

**Tech Stack:** React 19 · Vite 8 · TypeScript 6 strict · **pixi.js 8**(새 의존성 🔴) · Vitest 5 + jsdom · playwright-cli(스크린숏)

**Spec:** [docs/superpowers/specs/2026-11-12-stage-2-office-design.md](../specs/2026-11-12-stage-2-office-design.md) — 실행자는 이 계획과 설계를 함께 읽는다.

## Global Constraints

- web만 바꾼다. server·shared·hooks 수정 금지. 이벤트·화면 타입은 `@agent-office/shared/screen`에서만(`AgentView`·`Status`·`Activity`·`WaitingReason`·`ScreenMessage`).
- 새 의존성은 `pixi.js`(8.x 최신) **하나**, Task 1에서만 추가. `@pixi/react` 쓰지 않음. 그 밖의 패키지 금지.
- 외부 그림·글꼴 파일 없음. 모든 그림은 `apps/web/src/lib/render/sprites/` 속 픽셀 배열. 외부 요청 금지(S7).
- 말풍선·이름표·글 목록의 글은 **`textContent`만**(S5). `innerHTML`·`dangerouslySetInnerHTML` 금지.
- 값(설계 그대로): 논리 크기 `OFFICE_WIDTH = 320`, `OFFICE_HEIGHT = 192`, `TILE = 16`, 책상 6개, 구역 칸 3개(회의실 4), 휴게 공간 칸 4개, `MIN_POSE_MS = 600`, 걷기 `WALK_TILES_PER_SEC = 3`, `ticker.maxFPS = 12`, 배율은 정수 `max(1, floor(min(w/320, h/192)))`.
- `pixi.js`는 `lib/render/pixi-renderer.ts` 한 파일에서만 import한다(나머지는 jsdom에서 테스트되도록).
- TypeScript strict, `any` 금지, kebab-case 파일, 상대 import에 `.ts`/`.tsx` 확장자, 스타일은 CSS Modules.
- 커밋: `type(web): 한국어 요약 — 세부`, 제목 + 빈 줄 + 본문, `Co-Authored-By` 없음, push 금지. 서브에이전트 지시문·보고는 한국어. 커밋 전 `pnpm format:check`와 web `typecheck`·`lint`·`test`.
- 작업 브랜치에서 docs를 고치지 않는다 — **예외: Task 2가 에셋 출처 대장(`docs/operations/asset-provenance.md`)에 먼저 적는 것**(CLAUDE.md 에셋 규칙).

## 브랜치

한 브랜치 `stage-2/office`(설계·계획 커밋이 있는 `stage-2/plan`에서 시작)에 Task 1~8을 차례로 쌓는다(모두 web — 같은 앱이라 나누지 않음). Task 9는 컨트롤러.

## Review Focus

1. **걷는 중이거나 책상 밖에 있는 캐릭터가 `remove`됨** → 그 자리에서 문으로 걸어 나가고, 책상·구역 칸이 풀린다. → Task 5 테스트.
2. **`remove` 직후(퇴장 걷는 중) 같은 key가 다시 `upsert`** → 캐릭터가 둘이 되지 않고 퇴장을 취소해 원래 책상으로 돌아간다. → Task 5 테스트.
3. **에이전트 7명 이상** → 7~10번째는 휴게 공간, 11번째부터 화면에 없음(글 목록에는 있음). 책상이 비면 휴게 공간의 가장 먼저 온 캐릭터가 책상으로 걸어간다. → Task 4·5 테스트.
4. **탭을 오래 숨겼다가 다시 보임**(틱 간격 수 분) → 한 틱 dt는 최대 250ms로 잘라 순간이동하지 않고, 쌓인 최소 표시 시간은 그 사이 정상 처리된다. → Task 5 테스트.
5. **말풍선 글이 빈 문자열·`<b>x</b>`·80자** → 빈 글은 말풍선 숨김, 태그는 글자 그대로, 긴 글은 한 줄 말줄임. → Task 7 테스트.

---

### Task 1: 픽셀 배열 형식과 굽기 + pixi.js 설치

**Files:**
- Modify: `apps/web/package.json`, `pnpm-lock.yaml`(`pnpm --filter @agent-office/web add pixi.js@^8`)
- Create: `apps/web/src/lib/render/sprites/sprite.ts`, `sprite.test.ts`, `apps/web/src/lib/render/sprites/palette.ts`

**Interfaces:**
- Produces:
  - `export interface SpriteDef { readonly width: number; readonly height: number; readonly rows: readonly string[] }` — 한 글자 = 한 픽셀, `.` = 투명.
  - `export type Palette = Readonly<Record<string, string>>` — 글자 → `#rrggbb`.
  - `export function validateSprite(name: string, def: SpriteDef, palette: Palette): string[]` — 문제 목록(빈 배열 = 정상): 줄 수 ≠ height, 줄 길이 ≠ width, 팔레트에 없는 글자. 메시지에 `name`과 줄 번호 포함.
  - `export function spriteToRgba(def: SpriteDef, palette: Palette): Uint8ClampedArray` — 길이 `width*height*4`, `.`은 alpha 0.
  - `export function flipX(def: SpriteDef): SpriteDef`
  - `export function rectSprite(width: number, height: number, fill: string, border?: string): SpriteDef` — 큰 가구·바닥용 도우미(설계 §3.2).
  - `palette.ts`: `export const BASE_PALETTE: Palette`(약 26색, 외곽선 진갈색 한 색 `O`), 캐릭터 슬롯 글자 `export const CHARACTER_SLOTS = { hair: "H", hairShade: "h", shirt: "S", shirtShade: "s", skin: "K", skinShade: "k" } as const`(이 글자들은 `BASE_PALETTE`에 기본값을 둔다).

- [ ] **Step 1: 실패하는 테스트** — `validateSprite`: 정상 2×2 → `[]`; 줄 길이 1개 틀림 → 1개 문제(줄 번호 포함); 팔레트에 없는 글자 → 문제. `spriteToRgba`: `["O."]`·`{O:"#102030"}` → `[16,32,48,255, 0,0,0,0]`. `flipX`: `["AB"]` → `["BA"]`. `rectSprite(3,2,"F","O")` → `["OOO","OOO"]`(높이 2면 위아래가 다 테두리), `rectSprite(3,3,"F","O")` 가운데 `F`.
- [ ] **Step 2:** `pnpm --filter @agent-office/web test -- sprite` → 실패 확인.
- [ ] **Step 3: 구현** + `pnpm --filter @agent-office/web add pixi.js@^8`(lock 갱신). `BASE_PALETTE` 색은 시험판처럼 따뜻하고 차분한 계열.
- [ ] **Step 4:** 통과 + web typecheck·lint, `pnpm format:check`.
- [ ] **Step 5: 커밋** — `feat(web): 픽셀 배열 형식과 굽기 — 검사·RGBA·좌우 뒤집기, pixi.js 8 추가`

---

### Task 2: 사무실 그림과 배치

**Files:**
- Create: `apps/web/src/lib/render/sprites/office-sprites.ts`(바닥·벽·창·시계·화이트보드·게시판·문·책상·모니터·의자·책장·서류함·회의 테이블·의자·소파·탁자·화분·커피 머신·파쇄기·우편함 등 약 20종 + 모니터 화면 7종), `apps/web/src/lib/render/office-layout.ts`, `office-layout.test.ts`, `apps/web/src/lib/render/sprites/office-sprites.test.ts`
- Modify: `docs/operations/asset-provenance.md`(표에 한 줄 — **이 Task의 첫 커밋 전에**)

**Interfaces:**
- Consumes: Task 1 `SpriteDef`·`Palette`·`validateSprite`·`rectSprite`·`BASE_PALETTE`.
- Produces:
  - `office-sprites.ts`: `export const OFFICE_SPRITES: Readonly<Record<string, SpriteDef>>`, `export type MonitorScreen = "off" | "on" | "text" | "progress" | "check" | "alert" | "error"`, `export const MONITOR_SCREENS: Readonly<Record<MonitorScreen, SpriteDef>>`.
  - `office-layout.ts`:
    - `export const OFFICE_WIDTH = 320, OFFICE_HEIGHT = 192, TILE = 16`
    - `export interface Point { readonly x: number; readonly y: number }`(논리 px, 캐릭터는 발 위치)
    - `export interface Placement { readonly sprite: string; readonly x: number; readonly y: number }` — 그릴 가구(왼쪽 위 기준), `export const PLACEMENTS: readonly Placement[]`(그리는 순서 = 뒤에서 앞)
    - `export interface Desk { readonly id: number; readonly seat: Point; readonly monitor: Point }`, `export const DESKS: readonly Desk[]`(6개)
    - `export type ZoneName = "library" | "window" | "shredder" | "mailbox" | "meeting"`, `export const ZONE_SLOTS: Readonly<Record<ZoneName, readonly Point[]>>`(3개씩, `meeting`은 4)
    - `export const LOUNGE_SLOTS: readonly Point[]`(4개), `export const DOOR: Point`
    - `export const WAYPOINTS: { readonly nodes: readonly Point[]; readonly edges: readonly (readonly [number, number])[] }`
- 대장 한 줄: 에셋 `apps/web/src/lib/render/sprites/*.ts` | 직접 제작(코드 속 픽셀 배열, Claude Code가 그림) | 저장소 라이선스와 같음 | 없음 | 커밋 해시 | 넣은 날.

- [ ] **Step 1: 실패하는 테스트**
  - `office-sprites.test.ts`: `OFFICE_SPRITES`·`MONITOR_SCREENS`의 모든 그림에 `validateSprite(name, def, BASE_PALETTE)`가 `[]`; `MONITOR_SCREENS`에 7종이 모두 있음.
  - `office-layout.test.ts`: `DESKS.length === 6`; 모든 `PLACEMENTS`의 `sprite`가 `OFFICE_SPRITES`에 있고 그림이 사무실 안(`0 ≤ x`, `x+width ≤ 320`, 같은 식으로 y); 모든 좌석·구역 칸·휴게 칸·`DOOR`가 바닥 영역(y ≥ 32) 안; 모든 좌석·칸이 `WAYPOINTS`의 어떤 노드와 같거나 그 노드에서 한 직선(가로 또는 세로)으로 이어짐; `WAYPOINTS` 그래프가 연결 그래프(모든 노드가 0번에서 닿음).
- [ ] **Step 2:** web test -- office → 실패 확인.
- [ ] **Step 3: 구현** — 배치는 설계 §4(20×12 타일, 위 두 줄 벽, 책상 2줄×3, 자료실 왼쪽, 회의실 오른쪽 위, 휴게 공간 오른쪽 아래, 창가·파쇄기·우편함·문). 바닥 무늬는 대비 낮게(시험판 교훈). 대장 줄을 먼저 커밋에 넣는다.
- [ ] **Step 4:** 통과 + web typecheck·lint, `pnpm format:check`.
- [ ] **Step 5: 커밋** — `feat(web): 사무실 그림과 배치 — 가구·모니터 화면, 책상 6·구역 칸·길 그래프, 에셋 대장`

---

### Task 3: 캐릭터 그림

**Files:**
- Create: `apps/web/src/lib/render/sprites/character-sprites.ts`, `character-sprites.test.ts`, `apps/web/src/lib/render/character-look.ts`, `character-look.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `export type Pose = "sit-think" | "sit-read" | "sit-type" | "sit-watch" | "sit-raise-hand" | "sit-lean" | "sit-lean-mug" | "sit-slump" | "stand-shelf" | "stand-window" | "stand-shred" | "stand-mail" | "stand-gesture" | "stand" | "walk-down" | "walk-up" | "walk-left" | "walk-right"`
  - `export type Icon = "alert" | "check" | "cross" | "thought" | "hourglass" | "magnifier"`
  - `export const POSE_FRAMES: Readonly<Record<Pose, readonly SpriteDef[]>>` — 프레임 1~2개(타이핑·손 들기·걷기는 2). 모든 캐릭터 그림은 같은 틀 크기(`CHARACTER_WIDTH`·`CHARACTER_HEIGHT`, 시험판 20×26 근처)이고 발 기준점 `CHARACTER_FOOT: Point`(틀 안 좌표)를 export.
  - `export const HAIR_STYLES: readonly SpriteDef[]`(4종, 머리 부품 — 몸 프레임 위에 겹침) 그리고 각 포즈 프레임에서 머리를 겹칠 위치 `HEAD_OFFSETS: Readonly<Record<Pose, readonly Point[]>>`(프레임별). 뒷모습(`walk-up`·`stand-window`)용 머리는 `HAIR_STYLES_BACK: readonly SpriteDef[]`.
  - `export const ICON_SPRITES: Readonly<Record<Icon, SpriteDef>>`
  - `character-look.ts`: `export interface CharacterLook { readonly hairStyle: 0 | 1 | 2 | 3; readonly palette: Palette }`, `export function lookFor(key: string): CharacterLook` — key 해시로 결정적(같은 key → 같은 모습), `CHARACTER_SLOTS` 글자를 미리 정한 색 조합(머리 6·옷 6·피부 3)으로 바꾼 `BASE_PALETTE` 사본.

- [ ] **Step 1: 실패하는 테스트**
  - 모든 `POSE_FRAMES`·`HAIR_STYLES`·`HAIR_STYLES_BACK`·`ICON_SPRITES`가 `validateSprite(…, BASE_PALETTE)` `[]`; 모든 캐릭터 프레임이 같은 틀 크기; `Pose` 18종 모두 프레임 ≥1, `sit-type`·`sit-raise-hand`·`walk-*`는 프레임 2; `HEAD_OFFSETS`가 모든 포즈·프레임에 있음; `ICON_SPRITES` 6종.
  - `lookFor("s1")`를 두 번 부르면 같은 값; 서로 다른 key 20개 중 (hairStyle, 머리색, 옷색) 조합이 최소 10가지; 결과 팔레트가 `CHARACTER_SLOTS`의 글자를 모두 가짐.
- [ ] **Step 2:** web test -- character → 실패 확인.
- [ ] **Step 3: 구현** — 시험판 교훈(설계 §3.2): 부품 겹치기, 고정 틀과 기준점, 외곽선 한 색, 어두운 머리색은 외곽선과 섞이지 않게 한 단계 밝게. `sit-slump`은 얼굴을 책상에 대고 눈 감은 얼굴과 두 팔이 보이게(시험판에서 덩어리처럼 보인 것 고침). `sit-lean`·`sit-think`는 `sit-type`과 실루엣이 다르게(의자를 뒤로 뺌·팔 위치).
- [ ] **Step 4:** 통과 + typecheck·lint, format:check.
- [ ] **Step 5: 커밋** — `feat(web): 캐릭터 그림 — 자세 18종·머리 4종·아이콘 6종, key별 모습`

---

### Task 4: 모습 표·배정·경로 (순수 로직)

**Files:**
- Create: `apps/web/src/lib/render/pose-for.ts`, `pose-for.test.ts`, `apps/web/src/lib/render/seating.ts`, `seating.test.ts`, `apps/web/src/lib/render/path.ts`, `path.test.ts`

**Interfaces:**
- Consumes: Task 2 `ZoneName`·`DESKS`·`ZONE_SLOTS`·`LOUNGE_SLOTS`·`WAYPOINTS`·`Point`·`MonitorScreen`, Task 3 `Pose`·`Icon`.
- Produces:
  - `export type Place = { readonly kind: "seat" } | { readonly kind: "zone"; readonly zone: ZoneName }`
  - `export interface PoseSpec { readonly place: Place; readonly pose: Pose; readonly icon: Icon | null; readonly monitor: MonitorScreen }`
  - `export function poseFor(agent: Pick<AgentView, "status" | "activity">): PoseSpec` — 설계 §5.1 표 그대로(`working`인데 `activity`가 `null`이면 `think`로 본다). 서 있는 구역 자세: `search`→`stand-shelf`, `fetch`→`stand-window`, `delete`→`stand-shred`, `send`→`stand-mail`, `delegate`→`stand-gesture`. 휴게 공간 자리에서는 앉는 자세 대신 `stand`(Task 5가 바꿈).
  - `seating.ts`: `export type Seat = { readonly kind: "desk"; readonly deskId: number } | { readonly kind: "lounge"; readonly slot: number } | { readonly kind: "hidden" }`, `export interface Seating { seatOf(key: string): Seat; add(key: string): Seat; remove(key: string): void; promoted(): readonly string[] }` — `promoted()`는 마지막 호출 뒤 휴게 공간 → 책상으로 올라간 key들(Task 5가 걷게 함). `export function createSeating(): Seating`. `export interface ZoneSlots { claim(zone: ZoneName, key: string): Point; release(key: string): void }`, `export function createZoneSlots(): ZoneSlots`(칸이 다 차면 첫 칸에서 x+8씩 비켜 선 점).
  - `path.ts`: `export function findPath(from: Point, to: Point): Point[]` — from에서 가장 가까운 노드 → BFS(간선 길이 가중치 없이 노드 수 최소) → to에 가장 가까운 노드 → to. 같은 점이면 `[to]`. 반환은 거쳐 갈 점들(시작점 제외, 끝 포함).

- [ ] **Step 1: 실패하는 테스트**
  - `pose-for`: `it.each`로 설계 §5.1 표 14줄 전부(자리·자세·아이콘·모니터를 각각 단언). `working`+`activity: null` → `sit-think`.
  - `seating`: 7개 `add` → 1~6은 desk 0~5(처음 본 순서), 7번째는 lounge 0; 11번째는 hidden; 같은 key `add` 두 번 → 같은 자리; desk 2의 key `remove` → `promoted()`가 lounge 0이던 key를 돌려주고 `seatOf`가 desk 2; 다시 `promoted()` → `[]`. (Review Focus 3)
  - `zone slots`: library 3칸을 세 key가 claim → 서로 다른 점 3개; 4번째 → 첫 칸에서 x+8; `release` 뒤 다시 claim → 풀린 칸 재사용.
  - `path`: 어떤 책상 좌석 → `DOOR` 경로가 비어 있지 않고 마지막 점이 `DOOR`; 연속한 두 점이 가로 또는 세로 직선(x 같거나 y 같음); 같은 점 → `[to]`.
- [ ] **Step 2:** web test -- pose-for seating path → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** 통과 + typecheck·lint, format:check.
- [ ] **Step 5: 커밋** — `feat(web): 상태·활동 → 모습 표, 책상·구역 배정, 길 찾기`

---

### Task 5: 캐릭터 감독(director) — 시간·걷기·등장·퇴장 + 재생 테스트

**Files:**
- Create: `apps/web/src/lib/render/director.ts`, `director.test.ts`, `apps/web/src/lib/render/replay.test.ts`

**Interfaces:**
- Consumes: Task 2·3·4 전부, `AgentView`.
- Produces:
  - `export const MIN_POSE_MS = 600`, `export const WALK_TILES_PER_SEC = 3`, `export const MAX_TICK_MS = 250`
  - `export interface CharacterFrame { readonly key: string; readonly x: number; readonly y: number; readonly pose: Pose; readonly frame: number; readonly icon: Icon | null; readonly look: CharacterLook; readonly deskId: number | null; readonly monitor: MonitorScreen | null; readonly bubble: string; readonly status: Status; readonly label: string; readonly visible: boolean }` — `x`·`y`는 정수 논리 px(발 위치), `monitor`는 책상에 앉은 동안 그 책상 모니터 화면, `label`은 메인이면 `folder`, 서브면 `agentType ?? "서브에이전트"`, `visible`은 hidden 자리면 false.
  - `export interface Director { setAgents(agents: readonly AgentView[]): void; tick(now: number): readonly CharacterFrame[]; readonly reducedMotion: boolean }`
  - `export function createDirector(options: { now: number; reducedMotion: boolean }): Director`
  - 행동(설계 §5.2·§5.4 그대로): 캐릭터는 지금 보여 줄 모습의 자리로 간다; 도착 뒤 `MIN_POSE_MS` 동안 모습 유지, 그 사이 온 상태는 마지막 하나만 대기; 걷는 중 온 상태는 바로 목적지 변경; `waiting`은 즉시(걷는 중이면 책상으로 방향 전환, 아이콘·말풍선은 즉시); 첫 `setAgents`의 key는 자리에 바로 놓음, 그 뒤 새 key는 `DOOR`에서 걸어 들어옴; 사라진 key는 문으로 걸어가 도착하면 프레임에서 빠짐(자리·칸 해제는 사라지는 순간); 퇴장 중 같은 key가 다시 오면 퇴장 취소; 서브에이전트가 새로 올 때 같은 `sessionId`의 메인이 `delegate` 모습이면 회의실 메인 옆 칸을 먼저 들름; 휴게 공간 자리에서는 자세를 `stand`로; 한 틱 dt는 `MAX_TICK_MS`로 자름; `reducedMotion`이면 걷지 않고 바로 자리를 바꾸고 프레임은 항상 0; 프레임 번호는 12fps 기준(83ms마다 0↔1, 프레임 1개짜리는 0).

- [ ] **Step 1: 실패하는 테스트** (`director.test.ts`, 시계는 숫자로 직접 넘김)
  - 첫 `setAgents([edit 행])` → 첫 `tick`에서 그 책상 좌석 위치, `sit-type`.
  - 그 뒤 새 key `upsert` → 첫 프레임 위치가 `DOOR`, 걷기 자세, 몇 틱 뒤 좌석 도착.
  - `edit` 도착 → 100ms 뒤 `read`로 바뀜 → `tick(+300)`은 여전히 `sit-type`, `tick(+600)` 이후 `sit-read`.
  - `edit` 도착 → 100ms 뒤 `waiting` → 바로 다음 `tick`이 `sit-raise-hand`, 아이콘 `alert`.
  - `search` → 걸어서 library 칸으로 가는 중(아직 도착 전) `edit`이 옴 → 자료실을 거치지 않고 책상으로 방향 전환(위치가 책상 쪽으로 가까워짐), 도착 뒤 `sit-type`.
  - `search` 도착 직후 `edit` → 600ms 동안 `stand-shelf`, 그 뒤 책상으로 걸어감.
  - 자료실에 서 있는데 `waiting` → 다음 틱부터 아이콘 `alert`, 책상으로 걸어감, 도착 뒤 `sit-raise-hand`.
  - (Review Focus 1) 걷는 중 `remove` → 문으로 향함, 도착 뒤 프레임 목록에서 빠짐; 그 사이 그 책상에 새 key가 앉을 수 있음.
  - (Review Focus 2) `remove` 직후 같은 key `setAgents` → 프레임이 하나뿐, 다시 원래 책상으로.
  - (Review Focus 3) 7명 → 7번째 `stand` 자세로 휴게 칸; 책상 하나 `remove` → 7번째가 그 책상으로 걸어가 앉음.
  - (Review Focus 4) 도착 뒤 `tick(now + 600_000)` 한 번 → 위치가 한 틱에 `MAX_TICK_MS` 이상 움직이지 않음(걷는 중일 때 거리 ≤ 250ms × 3타일/초 × 16px), 대기 중이던 모습은 적용됨.
  - 안내 장면: 메인 `delegate`(회의실 도착) 상태에서 같은 세션 서브 key 새로 등장 → 회의실 칸을 거쳐(어느 틱에 회의실 칸 위치) 그 뒤 자기 책상.
  - `reducedMotion: true` → `search`가 오면 다음 틱에 바로 library 칸 위치, 모든 프레임 번호 0.
  - 라벨: 메인 `folder: "app"` → `"app"`; 서브 `agentType: "reviewer"` → `"reviewer"`; `agentType: null` → `"서브에이전트"`.
- [ ] **Step 2: 재생 테스트** (`replay.test.ts`) — 가짜 소켓으로 `createOfficeStore`(기존 `office-store.test.ts`의 가짜 소켓 방식)에 `snapshot` → 시각을 단 `upsert` 열을 보내고, 매 스토어 변경 때 `director.setAgents(snapshot.agents)`, 사이사이 `tick(t)`. 시나리오와 단언:
  - 질문 → Esc → 끝남: `waiting/question` → `done` → 자세 `sit-raise-hand` → (600ms 뒤) `sit-lean-mug`.
  - 빠른 읽기 연속(50ms 간격 `read`→`think`→`read`→`edit`): 600ms 동안 깜빡임 없이 첫 모습 유지 후 마지막 `edit`(중간 모습 생략).
  - 검색 → 고치기(설계 §5.2 예): 자료실 도착 → 600ms → 책상 타이핑.
  - 서브에이전트 부르기: 메인 `delegate` → 서브 행 등장 → 안내 장면.
  - 기다림이 걷는 중에 옴: 즉시 아이콘, 책상 도착 후 손 들기.
- [ ] **Step 3:** web test -- director replay → 실패 확인.
- [ ] **Step 4: 구현** — 캐릭터마다 작은 상태 기계(`entering`·`walking`·`showing`·`leaving`), 목표 모습과 대기 모습 하나. 위치 이동은 `findPath` 경로를 따라 `WALK_TILES_PER_SEC × 16` px/s, 걷기 방향은 이동 축으로.
- [ ] **Step 5:** 통과 + typecheck·lint, format:check.
- [ ] **Step 6: 커밋** — `feat(web): 캐릭터 감독 — 최소 표시 600ms, 기다림 즉시, 걷기·등장·퇴장·안내, 재생 테스트`

---

### Task 6: PixiJS 렌더러

**Files:**
- Create: `apps/web/src/lib/render/pixi-renderer.ts`, `apps/web/src/lib/render/scale.ts`, `scale.test.ts`, `apps/web/src/lib/render/bake-cache.ts`, `bake-cache.test.ts`

**Interfaces:**
- Consumes: Task 1 `spriteToRgba`·`flipX`, Task 2 `PLACEMENTS`·`OFFICE_SPRITES`·`MONITOR_SCREENS`·`DESKS`, Task 3 `POSE_FRAMES`·`HAIR_STYLES`·`HAIR_STYLES_BACK`·`HEAD_OFFSETS`·`ICON_SPRITES`·`CHARACTER_FOOT`, Task 5 `CharacterFrame`.
- Produces:
  - `scale.ts`: `export function fitScale(viewWidth: number, viewHeight: number): number` — `max(1, floor(min(w/320, h/192)))`.
  - `bake-cache.ts`: `export function characterFrameKey(look: CharacterLook, pose: Pose, frame: number): string`, `export function composeCharacter(look: CharacterLook, pose: Pose, frame: number): Uint8ClampedArray` — 몸 프레임 RGBA 위에 머리(`HEAD_OFFSETS`)를 겹친 결과(순수, jsdom 테스트 가능). 렌더러는 이 키로 텍스처를 한 번만 만든다.
  - `pixi-renderer.ts`(이 파일만 `pixi.js` import): `export interface OfficeRenderer { draw(frames: readonly CharacterFrame[]): void; setScale(scale: number): void; readonly ticker: { add(fn: () => void): void; start(): void; stop(): void; readonly started: boolean }; destroy(): void }`, `export async function mountPixiRenderer(host: HTMLElement): Promise<OfficeRenderer>` — `TextureStyle.defaultOptions.scaleMode = "nearest"`, `roundPixels: true`, `ticker.maxFPS = 12`, 배경·가구는 시작 때 한 번 그려 고정 컨테이너, 캐릭터·아이콘·모니터 화면만 `draw`에서 갱신(앉은 캐릭터가 없는 책상 모니터는 `off`), 그리는 순서는 y 기준(아래가 앞), 아이콘은 프레임 1에서 1px 위로(튐 — reducedMotion이면 프레임이 늘 0이라 안 튐), 캔버스 CSS `image-rendering: pixelated`, 크기 = 논리 크기 × 배율.

- [ ] **Step 1: 실패하는 테스트**
  - `fitScale(320,192)=1`, `(959,576)=2`, `(960,576)=3`, `(100,100)=1`, `(2000,400)=2`.
  - `composeCharacter`: 같은 입력 두 번 → 같은 배열; 결과 길이 = 틀 크기×4; `lookFor` 팔레트가 다르면 머리 영역 픽셀이 다름; `characterFrameKey`가 hairStyle·팔레트 머리색·옷색·pose·frame을 모두 반영(서로 다른 입력 → 다른 키).
- [ ] **Step 2:** web test -- scale bake-cache → 실패 확인.
- [ ] **Step 3: 구현** — `pixi-renderer.ts`는 jsdom에서 단위 테스트하지 않는다(WebGL 없음). Task 9의 스크린숏이 그 확인이다.
- [ ] **Step 4:** 통과 + typecheck·lint·**build**(pixi 번들 확인), format:check.
- [ ] **Step 5: 커밋** — `feat(web): PixiJS 렌더러 — 정수 배율·nearest·12fps, 캐릭터 합성 캐시`

---

### Task 7: 사무실 화면(React) — 장면 묶기·말풍선 오버레이·제목·에러 경계

**Files:**
- Create: `apps/web/src/lib/render/overlay.ts`, `overlay.test.ts`, `overlay.module.css`, `apps/web/src/features/office/office-scene.ts`, `office-scene.test.ts`, `apps/web/src/features/office/office-view.tsx`, `office-view.test.tsx`, `office-view.module.css`, `apps/web/src/features/office/office-error-boundary.tsx`, `apps/web/src/lib/office/waiting-title.ts`, `waiting-title.test.ts`
- Modify: `apps/web/src/app.tsx`(글 목록 대신 `OfficeView`), `apps/web/src/app.test.tsx`

**Interfaces:**
- Consumes: Task 5 `createDirector`·`CharacterFrame`, Task 6 `OfficeRenderer`·`mountPixiRenderer`·`fitScale`, 기존 `OfficeStore`·`EventList`.
- Produces:
  - `overlay.ts`: `export interface Overlay { update(frames: readonly CharacterFrame[], scale: number): void; destroy(): void }`, `export function createOverlay(container: HTMLElement): Overlay` — key마다 말풍선 요소와 이름표 요소를 만들어 재사용, 글은 `textContent`만, 위치는 `(x × scale, y × scale)`에서 캐릭터 머리 위/발밑(`transform: translate`), 빈 `bubble`이면 말풍선 숨김, 상태별 클래스(`waiting` 주황 테두리·굵게·z-index 최상, `failed` 빨강, `done` 초록), `visible: false`면 둘 다 숨김, 사라진 key 요소는 제거. 글자 크기는 배율과 무관.
  - `office-scene.ts`: `export interface OfficeScene { destroy(): void }`, `export async function startOfficeScene(options: { host: HTMLElement; overlayHost: HTMLElement; store: OfficeStore; mountRenderer: (host: HTMLElement) => Promise<OfficeRenderer>; reducedMotion: boolean; now: () => number; document: Document }): Promise<OfficeScene>` — 스토어 구독 → `director.setAgents`, ticker 콜백에서 `director.tick(now())` → `renderer.draw` + `overlay.update`, `visibilitychange`에서 `document.hidden`이면 `ticker.stop()` 아니면 `start()`, `ResizeObserver`(없으면 `window.resize`)로 `fitScale` → `renderer.setScale` + 오버레이 재배치, `destroy`에서 모두 해제.
  - `waiting-title.ts`: `export function waitingTitle(base: string, agents: readonly AgentView[]): string` — `waiting`이 n>0이면 `` `(기다림 ${n}) ${base}` ``, 아니면 `base`.
  - `office-view.tsx`: `export function OfficeView(props: { store: OfficeStore; mountRenderer?: (host: HTMLElement) => Promise<OfficeRenderer> }): React.JSX.Element` — 연결 상태 한 줄, 사무실 영역(캔버스 host + 오버레이 host, 가운데 정렬, 창이 1×보다 작으면 `overflow: auto`로 스크롤), 그 아래 `<details>`(기본 닫힘, 요약 "글 목록")에 기존 `EventList`; `useEffect`로 `startOfficeScene`(기본 `mountRenderer`는 `mountPixiRenderer`), `document.title`을 `waitingTitle("agent-office", agents)`로 갱신; `prefers-reduced-motion`은 `matchMedia`로 읽음.
  - `office-error-boundary.tsx`: `OfficeErrorBoundary` — 실패 시 고정 문구 "사무실을 그리지 못했습니다. 아래 글 목록을 보세요." 한 줄 + `EventList`.

- [ ] **Step 1: 실패하는 테스트**
  - `overlay`: 프레임 하나(`bubble: "auth.ts 읽는 중"`, 배율 3) → 말풍선 요소 `textContent`가 그 글, 위치 스타일에 `x*3`; (Review Focus 5) `bubble: "<b>x</b>"` → `textContent === "<b>x</b>"`, 자식 요소 0개; `bubble: ""` → 말풍선 숨김; 80자 → 요소에 말줄임 클래스(한 줄); `status: "waiting"` → waiting 클래스; 다음 `update`에 key가 없으면 요소 제거; `visible: false` → 숨김; 이름표 `textContent === label`.
  - `office-scene`: 가짜 렌더러(ticker 흉내)로 시작 → 스토어 변경 뒤 ticker 콜백 한 번 → `draw`가 그 key 프레임을 받음; `document.hidden = true` + `visibilitychange` → `ticker.stop` 호출, 다시 보임 → `start`; `destroy` → 렌더러 `destroy`·구독 해제.
  - `waitingTitle`: 0명 → base, 2명 → `"(기다림 2) base"`.
  - `office-view`: 가짜 `mountRenderer`로 렌더 → 연결 상태 글자, `<details>` 안에 글 목록, waiting 행이 있는 스토어면 `document.title`이 `(기다림 1)`로 시작; `mountRenderer`가 throw → `OfficeErrorBoundary` 문구와 글 목록이 보임.
  - `app.test.tsx`: 기존 단언을 새 구조에 맞춤(글 목록은 `<details>` 안).
- [ ] **Step 2:** web test → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** 통과 + typecheck·lint·build, format:check.
- [ ] **Step 5: 커밋** — `feat(web): 사무실 화면 — 장면 묶기, 말풍선·이름표 오버레이(textContent), 기다림 제목, 에러 경계`

---

### Task 8: 데모 모드(개발 서버에서만)

**Files:**
- Create: `apps/web/src/lib/office/demo-store.ts`, `demo-store.test.ts`
- Modify: `apps/web/src/app.tsx`(개발 빌드에서 `?demo=all`·`?demo=cycle`이면 데모 스토어)

**Interfaces:**
- Consumes: `OfficeStore`·`OfficeSnapshot`, `STATUSES`·`ACTIVITIES`.
- Produces:
  - `export const DEMO_ALL: readonly AgentView[]` — 메인 6명(책상: `waiting`·`done`·`failed`·`working/edit`·`working/read`·`working/execute`) + 서브 5명(구역: `search`·`fetch`·`delete`·`send`·`delegate`), 각자 말풍선 예(PRD 표의 말풍선 예), 폴더·agentType 다르게.
  - `export const DEMO_CYCLE: readonly AgentView[]` — 메인 하나의 상태·활동 14가지 순서(설계 §5.1 표 순서).
  - `export function createDemoStore(mode: "all" | "cycle", options?: { schedule?: (fn: () => void, ms: number) => () => void; periodMs?: number }): OfficeStore` — `all`은 고정, `cycle`은 `periodMs`(기본 3000)마다 다음 상태로 `upsert`처럼 바꿈. `connection: "open"`.
  - `app.tsx`: `import.meta.env.DEV`이고 쿼리에 `demo`가 있을 때만 `await import("./lib/office/demo-store.ts")`(프로덕션 번들에 들어가지 않게).

- [ ] **Step 1: 실패하는 테스트** — `DEMO_ALL`이 `toScreenMessage({type:"snapshot", agents: DEMO_ALL})`로 원소 손실 없이 통과(가드 기준으로 유효); `DEMO_CYCLE` 14개가 설계 §5.1 표의 (status, activity) 조합을 모두 덮음; `createDemoStore("cycle", {schedule: 가짜})` → 가짜 타이머를 한 번 돌리면 스냅샷의 유일한 행이 다음 상태.
- [ ] **Step 2:** web test -- demo → 실패 확인.
- [ ] **Step 3: 구현.**
- [ ] **Step 4:** 통과 + typecheck·lint·build, 그리고 `pnpm --filter @agent-office/web build` 산출물(`apps/web/dist`)에 `DEMO_` 문자열이 없음을 `grep -r "DEMO_ALL" apps/web/dist`(결과 없음)로 확인, format:check.
- [ ] **Step 5: 커밋** — `feat(web): 데모 모드 — 개발 서버에서 ?demo=all·cycle, 프로덕션 번들 제외`

---

### Task 9: 화면 확인·스크린숏 (컨트롤러)

서브에이전트가 아니라 컨트롤러가 한다. 사용자에게 손일을 시키지 않는다.

- [ ] **Step 1:** 전체 검사 `pnpm format:check && pnpm turbo run typecheck lint test build --force` 3회 연속 통과.
- [ ] **Step 2: 데모 스크린숏** — 개발 서버를 띄우고 playwright-cli로 `?demo=all` 한 장(1100×800), `?demo=cycle`로 14가지 상태를 각각 한 장(로드맵 완료 기준: 메인 하나로 모두 보임), 확대 한 장. 저장: scratchpad + 사용자 다운로드 폴더(`C:\Users\tlswl\Downloads\agent-office-stage2-*.png`).
- [ ] **Step 3: 실제 세션** — 이 PC에 설치된 hook + 개발 서버(실제 4280·4281)로, 이 세션에서 읽기·고치기·실행·검색·웹 검색·서브에이전트 부르기·질문 창(기다림)을 실제로 일으켜 각 순간 스크린숏. WS 기록기로 상태 변화도 남긴다.
- [ ] **Step 4: 전력** — 멈춤 동작 자체는 Task 7 `office-scene` 단위 테스트가 근거다. 실제로는 데모 페이지를 띄운 브라우저 프로세스의 CPU 시간 증가량(PowerShell `Get-Process`의 `CPU` 값, 10초 간격)을 (a) 보이는 상태 (b) 다른 탭을 앞에 띄워 가린 상태로 재서 (b)가 (a)보다 확실히 작은지 본다. 숫자는 ★② 리포트에 적는다.
- [ ] **Step 5: 디자인 점검** — impeccable로 화면 점검(사무실 가독성·말풍선·기다림 강조), 고칠 것은 Task를 더해 처리.
- [ ] **Step 6:** 띄운 프로세스 정리, 포트 비었음 확인.

### 마무리

Task마다 `reviewer`(항상)·`security`(Task 7 — 말풍선 표시, Task 1 — 새 의존성 `pixi.js`의 출처·설치 스크립트·외부 요청 여부) → 최종 전체 리뷰(가장 성능 좋은 모델) → ★② 한 번(스크린숏 묶음 + 리뷰 요약 + 정한 것 목록) → `stage-2/office` 한 번에 `--ff-only` 머지·push → worktree·브랜치 삭제 → `docs-writer`(로드맵 2단계 완료, 프론트엔드 규칙의 픽셀아트·말풍선·데모 모드, 테스트 전략 2단계 행, PRD 범위 확인).
