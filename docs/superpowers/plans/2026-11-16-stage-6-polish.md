# 6단계 다듬기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 말풍선을 사람 말로 읽히게 하고(서버), 캐릭터·이름표를 누르면 최근 10줄을 보이고, 얼굴이 보이게 하고, 5단계에서 넘긴 작은 흠을 정리한다(화면).

**Architecture:** 작업 A(`stage-6/server`)는 `packages/shared`의 `summarizeTool`과 `apps/server`의 말풍선 문구·가리기만 바꾼다(계약 모양 그대로). 작업 B(`stage-6/web`)는 `apps/web`만 — 기록은 화면 메모리의 순수 모듈(`agent-history.ts`)이 스토어 스냅샷을 비교해 쌓고, 누르기는 장면(`office-scene.ts`)이 이름표 버튼·화면 좌표 판정으로 key를 골라 React 기록 창에 넘긴다. A와 B는 앱이 갈려 동시에 진행한다.

**Tech Stack:** TypeScript strict, React 19, three 0.187, Vitest 5(jsdom), Hono 서버, pnpm 12 · Node 24.

**Spec:** [docs/superpowers/specs/2026-11-16-stage-6-polish-design.md](../specs/2026-11-16-stage-6-polish-design.md)

## Global Constraints

- 새 의존성·새 에셋(그림·소리·글꼴)·디스크/`localStorage` 기록 없음(🔴 영역을 건드리지 않는다).
- 화면은 보기만 — 기록 창·누르기가 서버나 Claude Code로 아무것도 보내지 않는다.
- 글은 `textContent`/React 텍스트로만(S5, `innerHTML`·`dangerouslySetInnerHTML` 금지).
- 기록은 key마다 최근 **10줄**(`HISTORY_MAX = 10`), 상대 시간은 열린 동안 **30초**마다 새로.
- 기록 창 폭 `min(288px, 사무실 폭 − 16px)`.
- 브랜치 꼬리 리드 이름표 칸 상한 **44** 논리 px(`LEAD_BRANCH_LABEL_MAX_LOGICAL`), 꼬리가 원문 **6글자** 미만만 남으면 `리드 N`.
- 성능 기준: 기본 창 CPU·GPU 3D가 5단계(125%: 2.44%·5.94%)의 +20% 이내.
- 파일·폴더 kebab-case, `any` 금지, 파일 250줄 넘기지 않기(넘으면 나눈다 — 기존 관행).
- 커밋 `type(scope): 한국어 요약 — 세부`, `Co-Authored-By` 넣지 않음. 각 브랜치 끝에서 `pnpm format:check` 포함 전체 검사.

## Review Focus

1. 기록 창이 열린 채 그 에이전트가 사라짐(세션 끝) → 창이 닫히고 오류 없음 — Task B3 테스트.
2. 말풍선 글이 HTML 모양(`<img src=x onerror=alert(1)>`) → 기록 창에 글자 그대로 — Task B3 테스트.
3. 캐릭터 둘이 겹친 곳을 누름 → 화면에서 앞(발 y가 큰) 캐릭터, 빈 바닥을 누르면 창 닫힘 — Task B2 테스트.
4. description이 공백뿐이거나 첫 줄이 빈 줄 → 명령 첫 줄로 되돌아감 — Task A1 테스트.
5. 다시 연결해 같은 말풍선이 snapshot으로 다시 옴 → 줄이 두 번 쌓이지 않음 — Task B1 테스트.

---

## 작업 A — `stage-6/server` (worktree `.claude/worktrees/stage-6-server`, main에서)

### Task A1: description 말풍선 · 생각 중 없애기

**Files:**
- Modify: `packages/shared/src/summarize.ts` (`summarizeTool`의 Bash·PowerShell 갈래)
- Modify: `apps/server/src/state.ts:44-50` (`BUBBLE.think`)
- Test: `packages/shared/src/summarize.test.ts`, `apps/server/src/state.test.ts`

**Interfaces:** 바뀌는 시그니처 없음. `summarizeTool(toolName, input): string` 동작만.

- [ ] **Step 1: 실패하는 테스트**

```ts
// summarize.test.ts
it("Bash는 description 첫 줄을 그대로", () => {
  expect(summarizeTool("Bash", { command: "git status", description: "작업 트리 상태 확인" })).toBe("작업 트리 상태 확인");
  expect(summarizeTool("PowerShell", { command: "ls", description: "Show files\nmore" })).toBe("Show files");
});
it("description이 비었거나 공백·빈 첫 줄이면 명령 첫 줄", () => {
  expect(summarizeTool("Bash", { command: "pnpm test", description: "   " })).toBe("pnpm test 실행 중");
  expect(summarizeTool("Bash", { command: "pnpm test", description: "\n둘째 줄" })).toBe("pnpm test 실행 중");
  expect(summarizeTool("Bash", { command: "pnpm test" })).toBe("pnpm test 실행 중");
});
// state.test.ts — UserPromptSubmit 뒤와 PostToolUse 뒤(think) 말풍선이 ""
```

- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/shared test -- summarize` · `pnpm --filter @agent-office/server test -- state` → 새 테스트 FAIL.
- [ ] **Step 3: 구현** — description의 첫 줄을 `trim()`해 비어 있지 않으면 그것, 아니면 지금 갈래. `BUBBLE.think = ""`. 서버에서 "생각 중"을 기대하던 기존 테스트는 `""`로 고친다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `pnpm turbo run typecheck lint test --filter=...shared --filter=...server`.
- [ ] **Step 5: 커밋** — `feat(server): 명령 말풍선은 description부터·생각 중 말풍선 없앰 — Bash·PowerShell description 첫 줄, BUBBLE.think 빈 글`

### Task A2: 가리기 누수 넷

**Files:**
- Modify: `apps/server/src/redact.ts` (`secret-assignment` 규칙 :777 근처, `maskAttachedP` :440, `replaceMatches` :470, 파일 머리 가려짐/안 가려짐 표 주석)
- Test: `apps/server/src/redact.test.ts`

**Interfaces:** `redact(text: string): string` 그대로.

- [ ] **Step 1: 실패하는 테스트** — 결과에 비밀 조각이 없어야 한다(`not.toContain`), 가린 표시는 기존 태그 형식 그대로.

```ts
it.each([
  ['DB_PASSWORD="fake"pass9', ["fake", "pass9"]],
  ["API_TOKEN=$(cat t)tail7", ["tail7"]],
  ["mysql -u root '-phunter2'", ["hunter2"]],
  ['mysql -u root "-phunter2"', ["hunter2"]],
  ["-phunter2 mysql -u root", ["hunter2"]], // 줄 맨 앞 — mysql 문맥 규칙과 같은 조건
])("%s 의 비밀 조각을 가린다", (input, secrets) => {
  const out = redact(input);
  for (const s of secrets) expect(out).not.toContain(s);
});
it("빈 일치가 나는 정규식에서도 멈추지 않는다", () => { /* replaceMatches에 빈 일치 패턴을 넘겨 끝나고 원문 유지 */ });
it("일반 -p 포트 플래그는 그대로", () => {
  expect(redact("ssh -p 2222 host")).toContain("-p 2222");
});
```

`replaceMatches`가 내보내지 않는 함수면 테스트용으로 내보내지 말고 `redact` 입력으로 빈 일치가 나는 경우를 만든다 — 만들 수 없으면 빈 일치 방어(`lastIndex` 한 칸 전진)만 넣고 그 이유를 주석 한 줄로.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/server test -- redact` → 새 줄 FAIL.
- [ ] **Step 3: 구현** — 값 끝을 "다음 공백·`;`·`&`·`|`까지"로(따옴표·`$(…)` 뒤 꼬리 포함), `maskAttachedP`가 따옴표로 시작하는 토큰과 줄 맨 앞 토큰도 보게. 선형 성능 주석(파일 머리)을 지킨다 — 백트래킹 중첩 금지.
- [ ] **Step 4: 통과 확인** — redact 전체 PASS(기존 성능 테스트 포함).
- [ ] **Step 5: 커밋** — `fix(server): 비밀값 가리기 누수 막기 — 따옴표·$() 뒤 꼬리, 따옴표 플래그·줄 맨 앞 -p, 빈 일치 방어`

**A 끝:** `pnpm format:check && pnpm turbo run typecheck lint test build` 통과 → `reviewer`·`security` 검수.

---

## 작업 B — `stage-6/web` (worktree `.claude/worktrees/stage-6-web`, main에서)

### Task B1: 기록 모으기

**Files:**
- Create: `apps/web/src/lib/office/agent-history.ts`, `apps/web/src/lib/office/relative-time.ts`
- Modify: `apps/web/src/lib/render/overlay-bubble.ts:64-71` (보이는 글 계산을 내보내는 함수로)
- Test: `apps/web/src/lib/office/agent-history.test.ts`, `apps/web/src/lib/office/relative-time.test.ts`

**Interfaces — Produces:**

```ts
// overlay-bubble.ts
export function visibleBubbleText(status: Status, bubble: string): string; // failed → failureText, "" → waiting만 "기다리는 중", 나머지 ""
// agent-history.ts
export const HISTORY_MAX = 10;
export interface HistoryLine { readonly at: number; readonly status: Status; readonly text: string }
export type HistoryMap = ReadonlyMap<string, readonly HistoryLine[]>;
export function recordAgents(prev: HistoryMap, agents: readonly AgentView[]): HistoryMap; // 안 바뀌면 prev 그대로(같은 객체)
export interface AgentHistory {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => HistoryMap;
  destroy: () => void;
}
export function createAgentHistory(store: OfficeStore): AgentHistory; // store를 구독해 agents 배열이 바뀔 때 recordAgents
// relative-time.ts
export function relativeTime(at: number, now: number): string; // <60s "방금", <60m "N분 전", 그 위 "N시간 전"
```

- [ ] **Step 1: 실패하는 테스트**
  - `recordAgents`: 빈 말풍선(일하는 중)은 줄을 안 만든다; 바로 앞 줄과 같은 글이면 안 더한다(같은 snapshot 두 번 → `toBe(prev)`); A→B→A는 세 줄; 11번째 줄이면 가장 오래된 것이 빠져 10줄; 목록에서 빠진 key는 지워진다; failed `막힘: server_error`는 `failureText`와 같은 글; waiting 빈 말풍선은 `기다리는 중`; `at`은 `updatedAt`.
  - `relativeTime`: `(0, 59_000)`→`방금`, `(0, 60_000)`→`1분 전`, `(0, 3_599_000)`→`59분 전`, `(0, 3_600_000)`→`1시간 전`, 미래 시각(`at > now`)→`방금`.
  - `createAgentHistory`: 가짜 스토어로 upsert 순서를 흘려 `getSnapshot()` 줄 수·구독 알림 횟수(안 바뀌면 알림 없음).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- agent-history relative-time` FAIL.
- [ ] **Step 3: 구현** — 위 시그니처. `overlay-bubble.ts`의 `bubbleText(f)`는 `visibleBubbleText(f.status, f.bubble)`를 부르게.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS.
- [ ] **Step 5: 커밋** — `feat(web): 에이전트 최근 기록 모으기 — 화면 메모리, key마다 10줄, 상대 시간`

### Task B2: 누르기 — 이름표 버튼 · 캐릭터 판정

**Files:**
- Create: `apps/web/src/lib/render/character-pick.ts`
- Modify: `apps/web/src/lib/render/overlay-tag.ts` (이름표만 `button type="button"` + `data-agent-key`), `apps/web/src/lib/render/overlay.ts` (이름표 접근 이름, 선택 표시), `apps/web/src/lib/render/overlay.module.css` (`.label` `pointer-events: auto; cursor: pointer`, `.selected` 테두리, `button` 기본 모양 지우기), `apps/web/src/features/office/office-scene.ts` (`onSelect`·`setSelected`)
- Test: `apps/web/src/lib/render/character-pick.test.ts`, `apps/web/src/features/office/office-scene.test.ts`, `apps/web/src/lib/render/overlay.test.ts`

**Interfaces — Produces:**

```ts
// character-pick.ts — 머리 점~발 점 세로, 폭 = 12 × fit.logicalScale CSS px 상자. 여럿이면 발 y가 큰(앞) 것. visible만.
export function pickCharacter(frames: readonly CharacterFrame[], fit: ViewFit, x: number, y: number): string | null;
// office-scene.ts
export interface CharacterPick { readonly key: string; readonly at: ScreenPoint; readonly zone: number | null }
export interface OfficeSceneOptions { /* 기존 */ onSelect?: (pick: CharacterPick | null) => void }
export interface OfficeScene { destroy(): void; setSelected(key: string | null): void }
// overlay.ts
export interface Overlay { update(...): void; destroy(): void; setSelected(key: string | null): void }
```

- `at`은 누른 캐릭터의 머리 점(`headPoint`, 오버레이 CSS px). 장면은 `host`의 `click`을 듣는다: 대상이 `[data-agent-key]` 이름표면 그 key, 아니면 `pickCharacter(frames, fit, offsetX, offsetY)`, 못 찾으면 `onSelect(null)`. 이름표 버튼은 `Enter`·`Space`로 같은 `click`이 난다(기본 버튼 동작).
- 이름표 접근 이름: `aria-label = "${label} · ${folder}"` — `CharacterFrame`에 `readonly folder: string`을 더한다(`frameFor`가 `c.target.folder`).
- `pick`에는 누른 캐릭터의 구역도 담는다: `zone = zoneOfDesk(frame.deskId)`(기록 창 머리 팀 색 띠용).
- 작은 창(`fit.small`)에서는 이름표가 숨으므로 몸 누르기만.

- [ ] **Step 1: 실패하는 테스트**
  - `pickCharacter`: 상자 안 → key; 두 캐릭터 상자가 겹친 점 → 발 y가 큰 쪽; 빈 곳 → null; `visible:false` 무시.
  - 장면: 이름표 버튼 click → `onSelect({key, at})`; 캔버스 빈 곳 click → `onSelect(null)`; `setSelected(k)` 뒤 그 이름표에 선택 클래스, 다른 key로 바꾸면 옮겨 감.
  - 오버레이: 이름표가 `BUTTON`이고 `type="button"`, `aria-label`에 역할과 폴더.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- character-pick office-scene overlay` FAIL.
- [ ] **Step 3: 구현** — 위 인터페이스. 말풍선·아이콘은 계속 `pointer-events: none`. `overlay-css.test.ts`가 묶는 값(패딩·테두리)은 그대로.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS.
- [ ] **Step 5: 커밋** — `feat(web): 캐릭터·이름표 누르기 — 이름표 버튼, 화면 좌표로 앞 캐릭터 고르기, 선택 표시`

### Task B3: 기록 창

**Files:**
- Create: `apps/web/src/features/office/history-panel.tsx`, `apps/web/src/features/office/history-panel.module.css`, `apps/web/src/features/office/history-placement.ts`
- Modify: `apps/web/src/features/office/office-view.tsx` (history 만들기·선택 상태·패널 붙이기, 두 모드 모두)
- Test: `apps/web/src/features/office/history-panel.test.tsx`, `apps/web/src/features/office/history-placement.test.ts`, `apps/web/src/features/office/office-view.test.tsx`

**Interfaces:**
- Consumes: B1 `createAgentHistory`·`HistoryLine`·`relativeTime`, B2 `onSelect`·`setSelected`.
- Produces:

```ts
// history-placement.ts — 오른쪽(at.x + 16) 먼저, 넘치면 왼쪽(at.x − 16 − width), 위아래는 at.y − 8에서 시작해 영역 안으로. 8px 안쪽 여백.
export function placeHistoryPanel(at: ScreenPoint, panel: { width: number; height: number }, area: { width: number; height: number }): ScreenPoint;
export const HISTORY_PANEL_MAX_WIDTH = 288;
// history-panel.tsx
export function HistoryPanel(props: {
  agent: AgentView; zone: number | null; lines: readonly HistoryLine[]; now: number;
  at: ScreenPoint; onClose: () => void;
}): JSX.Element;
```

- 머리: 팀 색 띠(이름표와 같은 `team0`~`team3` 색, B2 `CharacterPick.zone` — null이면 기본 진갈), 역할 글(`roleOf(agent).text`, 리드면 `agent.branch` 전체를 ` · `로 덧붙임), `agent.folder`, 상태 말(`일하는 중`·`기다림`·`끝냄`·`쉼`·`막힘` — PRD 상태 표 낱말).
- 몸: 최신 줄이 위, `relativeTime(line.at, now)` + 글, waiting·failed 줄은 상태색 점 + 점에 `aria-label`("기다림"·"막힘").
- `role="dialog"`, `aria-label="${역할} 최근 기록"`, 닫기 버튼 `aria-label="닫기"`. `Esc`·창 밖 `pointerdown`·닫기 버튼 → `onClose`. 열릴 때 닫기 버튼에 포커스, 닫히면 연 이름표로 포커스 되돌림(이름표로 연 경우).
- `now`는 `office-view`가 열려 있는 동안 30초 간격 `setInterval`로 갱신(닫히면 멈춤).
- 선택된 key가 snapshot에서 사라지면 `office-view`가 선택을 비운다(창 닫힘). 사무실 영역 크기가 바뀌면 `placeHistoryPanel`을 다시.

- [ ] **Step 1: 실패하는 테스트**
  - `placeHistoryPanel`: 오른쪽 자리 있음/없음(왼쪽으로)/둘 다 없음(영역 안으로 밀림), 아래 넘침 → 위로 밀림, 영역이 패널보다 작으면 (8,8).
  - `HistoryPanel`: 줄 순서(최신 위), 상대 시간 글, `<img src=x onerror=alert(1)>` 글이 텍스트 그대로(`container.querySelector("img")`가 null), Esc·닫기 버튼 → onClose, waiting 줄의 점 aria-label.
  - `office-view`: 이름표 click → 패널 열림; 그 에이전트 `remove` → 패널 사라짐; 빈 곳 click → 닫힘.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- history office-view` FAIL.
- [ ] **Step 3: 구현** — 위 인터페이스. 패널은 `.stage` 안 오버레이 위(z-index는 오버레이보다 위), 앱 모드 제목 띠 아래 영역에만. CSS 값(글자 12px 이상, 대비 4.5:1 이상)은 impeccable 기준.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS, `pnpm dev` 대신 `pnpm --filter @agent-office/web dev`로 `?demo=cycle`을 열어 playwright-cli로 이름표·몸 누르기 스크린숏. 앱 모드는 5단계처럼 `window.agentOffice` 가짜 브리지를 미리 넣어(playwright `addInitScript`) 960×608로.
- [ ] **Step 5: 커밋** — `feat(web): 최근 기록 창 — 누르면 10줄·상대 시간, Esc·밖 누르기로 닫힘, 사라지면 닫힘`

### Task B4: 리드 이름표 · 퇴장 말풍선 · 글자 묶음 줄임

**Files:**
- Modify: `apps/web/src/lib/render/lead-label.ts` (구역 찾기·순번 대체), `apps/web/src/lib/render/director.ts:222` (`zoneOf` 넘기기), `apps/web/src/lib/render/director-frame.ts` (`leaving`·`labelFallback` 필드), `apps/web/src/lib/render/overlay.ts` (넓은 칸·대체), `apps/web/src/lib/render/overlay-label-fit.ts`, `apps/web/src/lib/render/overlay-bubble.ts` (퇴장이면 말풍선 숨김), `apps/web/src/lib/render/middle-ellipsis.ts` (grapheme)
- Test: `lead-label.test.ts`, `director-leads.test.ts`, `overlay-label-fit.test.ts`, `overlay-bubbles.test.ts`, `middle-ellipsis.test.ts`

**Interfaces — Produces:**

```ts
// director-frame.ts CharacterFrame에 더함
readonly leaving: boolean;              // c.phase === "leaving"
readonly labelFallback: string | null;  // 브랜치 꼬리 이름표일 때만 "리드 N", 아니면 null
// lead-label.ts
export function labelLeads(frames: readonly CharacterFrame[], branchOf: (key: string) => string | null, zoneOf: (key: string) => number | null): readonly CharacterFrame[];
// overlay.ts
export const LEAD_BRANCH_LABEL_MAX_LOGICAL = 44;
// overlay-label-fit.ts — fit 결과가 원문 글자 묶음 6개 미만만 남기면 fallback을 맞춰 돌려준다
fit(key: string, label: string, boxWidthPx: number, status: Status, fallback?: string | null): string;
```

- `zoneOf`는 감독의 팀 상태: `teamState.zoneOfTeam.get(teamState.teamKeys.teamOf.get(key))` — `deskId`가 null인 리드(걸어 나가는 중)도 같은 구역으로 묶인다.
- 남은 글자 수 = 줄인 글에서 `…`를 뺀 grapheme 수.
- `middleEllipsis`는 `Intl.Segmenter(undefined, { granularity: "grapheme" })`로 나눈다(모듈에 하나 만들어 재사용).

- [ ] **Step 1: 실패하는 테스트**
  - `labelLeads`: 같은 구역 리드 둘 중 하나가 `deskId: null`(zoneOf는 같은 구역)이어도 둘 다 꼬리 이름표; 꼬리 이름표 프레임은 `labelFallback`이 `리드 1`·`리드 2`(온 순서).
  - 라벨 맞춤: 칸 44×scale에 `office-3d`가 그대로 들어감(측정기 글자당 6px, scale 2 → 88 − inset); 칸이 좁아 6글자 미만이면 fallback 글.
  - 오버레이: `leaving: true` 프레임은 말풍선 `hidden`, 이름표는 보임.
  - `middleEllipsis`에 가족 이모지 묶음(`String.fromCodePoint(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467)`)을 앞뒤에 둔 글을 넘겨도 묶음을 가르지 않음(결과에 홀로 남은 ZWJ·부분 코드 포인트 없음).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- lead-label director-leads overlay middle-ellipsis` FAIL.
- [ ] **Step 3: 구현** — 위 인터페이스. 이름표 칸은 `f.labelFallback !== null`일 때만 44, 아니면 28.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS, `?demo=all` 스크린숏에서 `office-3d`·`custom…` 등이 6글자 이상 보임.
- [ ] **Step 5: 커밋** — `fix(web): 리드 브랜치 이름표 읽히게 — 꼬리 칸 44·6글자 미만이면 리드 N, 책상 없는 리드 포함, 퇴장 중 말풍선 숨김, 글자 묶음 단위 줄임`

### Task B5: 제목 띠 칩 · 팻말 키 · 글 목록 연결 줄 · 말풍선 간격

**Files:**
- Modify: `apps/web/src/lib/office/office-summary.ts` (`SummaryPart.short`), `apps/web/src/features/office/app-title-bar.tsx`·`.module.css` (컨테이너 쿼리로 긴 글/짧은 글/기다림만), `apps/web/src/lib/render3d/sign-face.ts`·`sign-boards.ts` (문자열 키 → 값 비교), `apps/web/src/features/event-list/event-list.tsx` (`showConnection` prop), `apps/web/src/features/office/office-view.tsx` (`showConnection={false}`), `apps/web/src/lib/render/bubble-layout.ts` (재현될 때만)
- Test: `office-summary.test.ts`, `app-title-bar.test.tsx`·`app-title-bar-css.test.ts`, `sign-face.test.ts`·`sign-boards.test.ts`, `event-list.test.tsx`, `bubble-layout.test.ts`

**Interfaces — Produces:**

```ts
// office-summary.ts
export interface SummaryPart { readonly kind: SummaryKind; readonly text: string; readonly short: string }
// short: waiting "!N", failed "×N", hidden "+N팀", hidden-waiting "!+N팀"
// sign-face.ts — zoneFaceKey·plaqueFaceKey를 지우고
export function sameZoneFace(a: ZoneFace | null, b: ZoneFace | null): boolean;
export function samePlaqueFace(a: PlaqueFace | null, b: PlaqueFace | null): boolean;
// event-list.tsx
export function EventList(props: { store: OfficeStore; showConnection?: boolean }): JSX.Element; // 기본 true
```

- 칩: 각 칩이 긴 글·짧은 글 두 `span`을 갖고(짧은 글 칩엔 `title`·`aria-label`에 긴 글), 제목 띠 칩 영역의 `@container` 폭에 따라 ① 긴 글 ② 짧은 글 ③ 기다림 칩만(짧은 글). 문턱 폭은 480×320·960×608 스크린숏으로 정하고 CSS 테스트에 묶는다. 기다림 칩은 어느 단계에서도 숨지 않는다.
- 팻말: `sign-boards.ts`의 판마다 지난 면 값을 들고 `same…Face`로 비교 — 매 틱 문자열을 만들지 않는다. `invalidate()`는 지난 면을 null로.
- 말풍선 간격: `?demo=all` 1280×800·960×608에서 이웃 말풍선 상자 사이가 4px 미만인 쌍이 있으면 `bubble-layout`에 최소 간격 4px(테스트로 묶음), 없으면 코드 그대로 두고 B7 리포트에 "재현 안 됨".

- [ ] **Step 1: 실패하는 테스트** — `summaryParts`의 `short`; 칩 DOM에 두 span·`aria-label`; CSS 테스트가 컨테이너 쿼리 문턱·기다림 칩 숨김 없음 확인; `sameZoneFace` 표(이름·hidden·hiddenWaiting 각각 다를 때 false, null 쌍 true); 같은 보드를 두 번 `setBoard` → 두 번째에 그리기 0회(기존 테스트가 있으면 유지); `EventList showConnection={false}`면 "연결됨" 글 없음.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- office-summary app-title-bar sign event-list` FAIL.
- [ ] **Step 3: 구현** — 위 인터페이스.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS, 앱 모드 480×320 스크린숏에서 칩이 잘리지 않음.
- [ ] **Step 5: 커밋** — `fix(web): 작은 창 칩 줄임·팻말 키 할당 없애기·글 목록 연결 줄 하나로`

### Task B6: 얼굴 보이기 · 조명 (시간 상자)

**Files:**
- Modify: `apps/web/src/lib/render3d/office-props.ts` (책상·모니터·자리 방향), `apps/web/src/lib/render3d/monitor-screens.ts`, `apps/web/src/lib/render3d/room.ts:100-150` (빛), 필요하면 `apps/web/src/lib/render/office-layout.ts`(자리 점)·`office-paths.ts`
- Test: 기존 `office-props.test.ts`·`monitor-screens.test.ts`·`office-layout.test.ts`·`office-paths.test.ts`·`zone-slots.test.ts`가 그대로 통과(방향 값만 바뀐 테스트는 새 방향으로 고침 — 자리 수·구역 규칙 테스트는 손대지 않음)

**Interfaces:** 바깥 시그니처 그대로(`facingYaw`, `MONITOR_OFFSET` 값만 바뀔 수 있음).

- [ ] **Step 1: 기준 스크린숏** — `?demo=all` 앱 모드 960×608(사무실 960×576)·1920×1009를 `scratchpad/stage-6/b6-before-*.png`로.
- [ ] **Step 2: 방향 바꾸기** — 설계 §4 후보 중 하나(앉은 사람이 카메라 쪽 남·동을 보게 + 모니터 대신 `laptop.glb` 또는 낮춘 모니터, 상태색은 카메라에서 보이는 면 — 노트북 뒷면 불빛 등). 새 에셋 없음.
- [ ] **Step 3: 확인 기준** — 스크린숏에서 ① 앉은 캐릭터 얼굴(눈)이 보임 ② 타이핑 손이 보임 ③ 책상마다 상태색이 카메라에서 보임 ④ 사람이 책상·벽을 뚫고 걷지 않음(`?demo=cycle`로 걷기 장면) ⑤ 기존 배치·길 테스트 통과.
- [ ] **Step 4: 조명** — `HemisphereLight`·`DirectionalLight` 세기·색·방향만 조정해 바닥·벽·책상 윗면이 다른 밝기로 구분되게(전후 스크린숏). 그림자 맵은 쓰지 않는다(쓰려면 B7 측정이 기준 안일 때만).
- [ ] **Step 5: 시간 상자** — Step 3 ①~⑤를 못 맞추면 방향 변경은 되돌리고(조명만 남김) `progress.md`에 막힌 이유를 적는다.
- [ ] **Step 6: 커밋** — `feat(web): 앉은 캐릭터 얼굴이 보이게·조명 면 구분 — <택한 방법>`

### Task B7: 마무리 점검

- [ ] **Step 1: impeccable 점검** — 기록 창·이름표 버튼·칩 포함. P0·P1을 고쳐 0건, 휴리스틱 19/32 이상.
- [ ] **Step 2: 스크린숏** — 개발 서버 브라우저·앱 모드 960×608·480×320·1920×1009, 기록 창 열린 장면(`scratchpad/stage-6/`).
- [ ] **Step 3: 전체 검사** — `pnpm format:check && pnpm turbo run typecheck lint test build --force` 통과.
- [ ] **Step 4: 커밋**(고친 것이 있으면) — `fix(web): impeccable 점검 반영 — <요약>`

**B 끝:** `reviewer`·`security` 검수.

---

## 합친 확인 · ★② · 머지

- [ ] A·B를 합친 확인용 worktree(detached, `git merge --no-commit`)에서 전체 검사 → 데스크톱 `dist`로 설치판 교체.
- [ ] 설치판 실제 세션: Bash description 말풍선, 생각 중 말풍선 없음, 캐릭터 눌러 기록 창, 기본 창·최대화 CPU·GPU 30초 평균(5단계 방법), 바깥 연결 0.
- [ ] ★② 리포트: 리뷰·보안 결과, 스크린숏, 측정, B6 결과(택한 방법 또는 되돌린 이유), 말풍선 간격 결과.
- [ ] 승인 뒤: A ff → push, B `git rebase main` → 검사 → ff → push, worktree·브랜치 정리, docs-writer.
