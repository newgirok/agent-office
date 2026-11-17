# 7단계 작은 흠 정리 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기다림 상태·이름표·기록 창이 곁눈질 한 번에 잘못 읽히는 작은 흠을 없앤다.

**Architecture:** 작업 A(`packages/shared`·`apps/server`)는 상태 기계(`state.ts`)·계약(`hook-input.ts`)·요약(`summarize.ts`)만, 작업 B(`apps/web`)는 이름표 맞춤·기록 모으기·기록 창·작은 화면 흠만 고친다. 둘은 파일이 겹치지 않아 동시에 간다.

**Tech Stack:** TypeScript strict, zod, Vitest, React, three.js(손대지 않음).

**Spec:** `docs/superpowers/specs/2026-11-17-stage-7-small-fixes-design.md`

## Global Constraints

- 새 의존성·새 에셋·디스크/`localStorage` 기록 없음, 포트·Origin·hook 설치 변경 없음(🔴 영역을 건드리지 않는다).
- 화면은 보기만, 글은 `textContent`/React 텍스트로만(S5, `innerHTML`·`dangerouslySetInnerHTML` 금지).
- 세션·에이전트 id 상한 **128자**(계약), 표시 자르기 `ID_MAX`(128)는 그대로 둔다.
- 리드 꼬리·역할 밖 이름 칸 **44** 논리 px, 원문 **6글자** 미만이면 대체 글(리드는 `리드 N`, 역할 밖 이름은 앞 6글자 + `…`).
- 기록은 key마다 **10줄**, 중복 판정은 **글과 `updatedAt`이 둘 다 같을 때**만.
- impeccable: P0·P1 0건, 휴리스틱 **20/32** 이상. 성능: 6단계(250%: 기본 2.40%/14.45%)의 +20% 이내.
- 파일·폴더 kebab-case, `any` 금지, 파일 250줄 넘기지 않기(넘으면 나눈다).
- 커밋 `type(scope): 한국어 요약 — 세부`, `Co-Authored-By` 넣지 않음. 각 브랜치 끝에서 `pnpm format:check` 포함 전체 검사. docs는 고치지 않는다(머지 뒤 docs-writer).

## Review Focus

1. 승인 기다림 중 다른 도구 Post가 온 뒤 **같은 이름 도구의 Post**가 오면 기다림이 풀린다(노랑이 영영 남지 않음) — Task A1 테스트.
2. 승인 기다림 중 `Stop`·`UserPromptSubmit`·`SessionEnd`가 오면 기다림이 풀린다 — Task A1 테스트.
3. 다시 연결해 같은 행이 snapshot으로 다시 오면 기록 줄이 늘지 않는다 — Task B2 테스트.
4. 같은 구역 리드 둘이 칸 폭이 달라 한쪽만 6글자 미만이 되는 경우 → 둘 다 `리드 N`; 구역이 다른 리드는 영향 없음 — Task B1 테스트.
5. 길이 129자 `session_id` 이벤트는 버려지고 "버린 수"의 `schema`로 세지며 서버는 계속 돈다 — Task A2 테스트.

---

## 작업 A — `stage-7/server` (worktree `.claude/worktrees/stage-7-server`, main에서)

### Task A1: 질문 창 말풍선 · 병렬 도구가 승인 기다림 안 지움 · SubagentStop 기억

**Files:**
- Modify: `apps/server/src/state.ts` (`PermissionRequest`·`PostToolUse`/`PostToolUseFailure`·`SubagentStop` 갈래)
- Test: `apps/server/src/state.test.ts` (커지면 `state-permission.test.ts`로 나눔)

**Interfaces:** 바깥 시그니처 그대로. 동작만 바뀜.

- [ ] **Step 1: 실패하는 테스트**
  - `PermissionRequest(tool_name "AskUserQuestion")` → upsert의 `status "waiting"`, `waitingReason "question"`, `bubble`이 `BUBBLE.question`과 같음(승인 기다림 글 아님).
  - `PreToolUse(Bash, id1)` → `PermissionRequest(Bash)` → `PostToolUse(Read, id2)`(다른 이름) → 행은 여전히 `waiting`·`waitingReason "permission"`·말풍선 그대로, `finishedTools`에 id2(같은 id2의 늦은 `PreToolUse`가 행을 working으로 안 바꿈으로 확인).
  - 이어서 `PostToolUse(Bash, id1)` → 기다림이 풀려 지금과 같은 다음 상태.
  - 기다림 중 `Stop` / `UserPromptSubmit` / `SessionEnd` 각각 → 기다림 풀림(기존 동작 묶기 — 이미 통과하면 그대로 둔다).
  - 가드 도구 이름이 null(`Notification` 승인 계열로 건 가드)일 때 다른 이름 Post → 지금 동작 그대로(기다림 풀림).
  - 행 없는 key로 `SubagentStop` → 메시지 없음, 그 뒤 같은 key의 `PreToolUse` → 메시지 없음(행을 다시 만들지 않음).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/server test -- state` → 새 테스트 FAIL.
- [ ] **Step 3: 구현**
  - `PermissionRequest`: 보정한 도구 이름이 `AskUserQuestion`이면 `PreToolUse`의 질문 갈래와 같은 `NextView`. 가드는 지금처럼 건다.
  - `PostToolUse`/`Failure`: `finishedTools` 기록 뒤, 가드가 있고 `guard.toolName !== null && guard.toolName !== input.tool_name`이면 상태를 바꾸지 않고 `[]`.
  - `SubagentStop`: 행이 없어도 `endedKeys.set(key, meta.receivedAt + ENDED_MEMORY_MS)`, 메시지는 `[]`.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, 서버 전체 test PASS.
- [ ] **Step 5: 커밋** — `fix(server): 질문 창은 질문 말풍선·병렬 도구 Post가 승인 기다림을 안 지움·행 없는 SubagentStop도 끝남 기억`

### Task A2: id 128자 상한 · 기본 무시 문자 description · 테스트 구멍

**Files:**
- Modify: `packages/shared/src/hook-input.ts` (`common.session_id`·`agent_id`), `packages/shared/src/index.ts`(내보내기 필요 시)
- Modify: `apps/server/src/state.ts:53` (`ID_MAX`를 shared 상수에서 가져옴 — 값 128 그대로)
- Modify: `packages/shared/src/summarize.ts` (`FORMAT_CHARS_RE`·`firstLine` 판단)
- Test: `packages/shared/src/hook-input.test.ts`, `packages/shared/src/summarize.test.ts`, `apps/server/src/state.test.ts`(또는 이벤트 받기 테스트)

**Interfaces:**
- Produces: `export const HOOK_ID_MAX = 128` (`packages/shared`) — 서버 `ID_MAX`가 이 값을 쓴다.

- [ ] **Step 1: 실패하는 테스트**
  - 계약: `session_id` 128자 → 통과, 129자 → 실패. `agent_id` 같음.
  - 서버 이벤트 받기: 129자 `session_id` POST → 화면 메시지 없음, drop counter의 `schema` 횟수 +1(기존 계약 위반 테스트와 같은 방식).
  - 요약: `summarizeTool("Bash", { command: "pnpm test", description: "ㅤㅤ" })` → `"pnpm test 실행 중"`; `description: "\u0007\u0008"` → 같음; `description: "​확인"` → 지금 동작(서식 문자 거른 판단으로 description 사용) 유지. 테스트 파일에는 문자를 `String.fromCharCode`로 만든다(도구 입력의 `\u` 이스케이프가 실제 제어 문자로 박히는 문제 방지).
  - `forgetFinishedToolsForSession`: 세션 S1·S2에 끝난 도구가 하나씩 → S1 `SessionEnd` 뒤 S2 도구 id의 늦은 `PreToolUse`는 여전히 무시된다(S2 기억은 남음). S1 쪽 기억이 지워졌는지는 공개 경로로 볼 수 없으면(S1은 끝난 세션이라 행이 안 생김) 함수를 테스트용으로 내보내지 말고 보고서에 이유만 적는다.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/shared test -- hook-input summarize` · `pnpm --filter @agent-office/server test` → 새 테스트 FAIL.
- [ ] **Step 3: 구현** — `z.string().max(HOOK_ID_MAX)`(`agent_id`는 `.optional()` 유지). 요약 판단용 정규식을 `/[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Cc}]/gu`로 넓히되 말풍선 글 자체는 바꾸지 않는다(판단에만).
- [ ] **Step 4: 통과 확인** — `pnpm turbo run typecheck lint test --filter=@agent-office/shared --filter=@agent-office/server --filter=@agent-office/web`(shared를 쓰는 web도 타입 확인).
- [ ] **Step 5: 커밋** — `fix(shared): 세션·에이전트 id 128자 상한·기본 무시 문자뿐인 description은 명령 첫 줄 — 계약 위반은 schema로 셈, 끝난 도구 기억 세션별 지우기 테스트`

**A 끝:** `pnpm format:check && pnpm turbo run typecheck lint test build`.

---

## 작업 B — `stage-7/web` (worktree `.claude/worktrees/stage-7-web`, main에서)

### Task B1: 리드 이름표 구역 통일 · 역할 밖 이름 44칸

**Files:**
- Modify: `apps/web/src/lib/render/overlay-label-fit.ts` (`needsFallback` 결과를 돌려주기), `apps/web/src/lib/render/overlay-label.ts` (구역별 두 번째 단계·칸 폭), `apps/web/src/lib/render/director.ts:159` 근처(역할 밖 이름의 대체 글)
- Test: `overlay-label-fit.test.ts`, `overlay-label.test.ts`, `director-leads.test.ts`

**Interfaces:**
- `LabelFitter.fit(...)`의 결과에 `fellBack: boolean`(대체 글로 바뀌었나)을 더한다 — 캐시된 값에 함께 둔다. 다른 바깥 시그니처는 그대로.
- 역할 밖 이름 프레임은 `labelFallback`에 "앞 6글자(글자 묶음) + `…`"를 넣는다 — 그래서 칸 폭 44 규칙(`labelFallback !== null`)이 그대로 적용된다. 역할 표 판정은 기존 역할 모듈(`role.ts`)의 것을 쓴다.

- [ ] **Step 1: 실패하는 테스트**
  - 같은 구역 리드 둘, 측정 함수를 가짜로 둬 한쪽만 6글자 미만 → 둘 다 `리드 N` 글. 다른 구역 리드는 꼬리 그대로.
  - 둘 다 6글자 이상이면 둘 다 꼬리(지금 동작).
  - `custom-worker` 서브에이전트 프레임 → `labelFallback === "custom…"`, 칸 `44 × scale`; 들어가면 가운데 줄임 글, 6글자 미만이면 `custom…`. 역할 표 안 이름(`reviewer` 등)은 `labelFallback === null`, 28 칸.
  - 같은 틱을 두 번 돌려도 측정 함수 호출 수가 늘지 않음(두 번째 단계는 캐시만 읽음).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- overlay-label director-leads` FAIL.
- [ ] **Step 3: 구현** — 구역 묶음은 프레임의 기존 구역 정보로 모은다. 두 번째 단계용 모음은 오버레이가 들고 재사용(틱마다 새 Map·배열 금지).
- [ ] **Step 4: 통과 확인** — web test 전체 PASS.
- [ ] **Step 5: 커밋** — `fix(web): 같은 구역 리드 이름표는 한 방식으로·역할 표 밖 이름은 44칸·앞 6글자 — 구역별 두 번째 단계는 캐시만 읽음`

### Task B2: 기록이 같은 명령 두 번을 센다 · 머리 가운데 줄임 · destroy 테스트

**Files:**
- Modify: `apps/web/src/lib/office/agent-history.ts` (`recordAgents` 중복 판정)
- Modify: `apps/web/src/features/office/history-panel.tsx`·`history-panel.module.css` (머리 브랜치·프로젝트)
- Test: `agent-history.test.ts`, `history-panel.test.tsx`

**Interfaces:** `recordAgents(prev, agents): HistoryMap` 시그니처 그대로.

- [ ] **Step 1: 실패하는 테스트**
  - 같은 글 `A`가 `updatedAt` 1000·2000으로 두 번(사이에 빈 글 upsert) → 2줄.
  - 같은 행(글 `A`, `updatedAt` 1000)이 snapshot으로 다시 옴 → 1줄 그대로(Review Focus 3).
  - 실제 순서 재생: 기존 감독·재생 테스트의 기록(`PreToolUse`→`PostToolUse`→다음 `PreToolUse`)을 서버 상태 기계에 흘려 나온 upsert들로 `recordAgents`를 돌리면, 도구 한 번에 줄 하나. 같은 글로 `updatedAt`만 바뀐 upsert가 나와 줄이 늘면 규칙을 좁히고(설계 §3.3) 보고서에 이유.
  - `destroy()` 뒤 store 변경 → `getSnapshot()`이 그대로, 리스너 호출 0.
  - 머리: 브랜치 `feature/very-long-branch-name-for-stage-7`·좁은 폭 → 가운데 줄임 글(`middleEllipsis` 결과와 같음), `title`에 전체 이름; 줄이지 않았으면 `title` 없음.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- agent-history history-panel` FAIL.
- [ ] **Step 3: 구현** — 중복 판정 `last.text === text && last.at === agent.updatedAt`. 머리 줄임은 기존 `middle-ellipsis.ts`와 측정(기록 창 폭 `min(288px, 사무실 폭 − 16px)` 안)으로; CSS `text-overflow` 끝 줄임은 뺀다.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS.
- [ ] **Step 5: 커밋** — `fix(web): 기록 창이 같은 명령 두 번을 두 줄로·머리 브랜치 가운데 줄임 — 중복은 글과 updatedAt이 같을 때만`

### Task B3: 작은 화면 흠

**Files:**
- Modify: `apps/web/src/features/office/office-view.tsx`·`use-history-panel.tsx`(장면 다시 만들 때 `setSelected` 재동기화), `apps/web/src/features/office/app-title-bar.tsx:116` (`title`), `apps/web/src/lib/render/overlay-label.ts`·팀 판 면 값 쓰는 곳(바뀔 때만 쓰기), 에러 경계 테스트(`event-list-error-boundary`·`office-error-boundary` 쪽 테스트 중 React 콘솔 출력이 나는 것)
- Test: 각 파일의 기존 테스트

**Interfaces:** 바깥 시그니처 그대로.

- [ ] **Step 1: 실패하는 테스트**
  - 기록 창이 열린 채 장면이 다시 만들어짐(store 바꿈) → 새 장면의 그 key 이름표에 선택 표시.
  - 칩: 긴 글이 다 보이는 단계 → `title` 속성 없음; 짧은 글 단계 → `title`에 긴 글.
  - 이름표: 같은 프레임을 두 번 → 두 번째에 `setAttribute("aria-label", …)` 호출 0(감시용 spy). `+N팀` 판 면 값도 같은 방식.
  - 에러 경계 테스트: 그 테스트 안에서만 `console.error`를 spy로 막고 끝에 복원 — 테스트 출력에 React 에러 문구가 없음.
- [ ] **Step 2: 실패 확인** — 해당 테스트 FAIL.
- [ ] **Step 3: 구현** — 위 동작. 전역 콘솔 끄기 금지.
- [ ] **Step 4: 통과 확인** — web test 전체 PASS, 출력에 경고 없음.
- [ ] **Step 5: 커밋** — `fix(web): 장면 다시 만들 때 선택 테두리·칩 title 중복 없앰·이름표 값은 바뀔 때만 씀·에러 경계 테스트 출력 깨끗이`

### Task B5: 리드는 팀 머리에 — 구역 자리 배치 다시 (설계 §3.6, 2026-11-17 추가)

B3 뒤, B4(마무리 점검) 앞에 한다 — B4의 impeccable·스크린숏이 새 배치를 본다.

**Files:**
- Modify: `apps/web/src/lib/render/office-layout.ts` (`buildDesks`·`ZONE_SIGNS`·머리 주석), `apps/web/src/lib/render/office-paths.ts` (새 통로), `apps/web/src/lib/render3d/office-props.ts` (책상·의자·노트북, 리드 책상), `apps/web/src/lib/render3d/zone-rugs.ts` (깔개 가운데)
- Test: `office-layout.test.ts`, `office-paths.test.ts`, `office-props.test.ts`, `zone-rugs.test.ts`, `path.test.ts`, `zone-slots.test.ts`, `zone-seating.test.ts`

**Interfaces:** `DESKS: readonly Desk[]`(24개, `Desk.head`는 구역마다 하나), `SEATS_PER_ZONE = 6`, `ZONE_ORIGINS` 그대로. 좌표 값만 바뀐다.

- [ ] **Step 1: 실패하는 테스트**
  - 구역마다 머리 자리(`head`) 하나: 그 자리 x가 같은 구역 다른 자리 모두보다 작다(가장 서쪽), y는 그 구역 자리 y의 최소·최대 가운데 ±2.
  - 멤버 5자리: 리드에 가까운 열 2자리(x 같음), 그 앞 열 3자리(x 같음, 가까운 열보다 동쪽), 각 열 안 y 간격이 같다.
  - 모든 앉은 방향 `SEATED_FACING`(동쪽) 그대로, 리드 책상은 멤버 책상과 다른 가구 구성(테스트는 배치 목록에서 리드 책상 발자국이 멤버 책상보다 크거나 모델 조합이 다름).
  - 기존 묶기 그대로 통과: 길 간선·문·구역 칸·쉼 칸을 막지 않음, 바닥 발자국끼리·팻말과 겹치지 않음, 세로 통로 여유 ≥ 6px, 팻말 가운데 = 깔개 가운데 = 책상 묶음 가운데(±1), 모든 자리가 문에서 길로 닿음.
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- office-layout office-paths office-props zone-rugs path zone-slots zone-seating` FAIL(새 테스트).
- [ ] **Step 3: 구현** — 좌표는 가구 발자국으로 재서 정한다(설계 §3.6 빌더에게 맡김). 새 에셋 없음.
- [ ] **Step 4: 확인** — web test 전체 PASS. 개발 서버 `?demo=all`·`?demo=cycle` 스크린숏(앱 모드 960×608·1920×1009): ① 구역마다 리드가 머리(서쪽 가운데)에 보이고 리드 책상이 구분됨 ② 앉은 얼굴·노트북 불빛 보임 ③ 걷는 사람이 책상을 뚫지 않음 ④ 이름표·말풍선이 읽힘(겹치면 고친다). SDD 작업 공간 `shots-B5/`.
- [ ] **Step 5: 커밋** — `feat(web): 리드는 팀 머리에 — 구역 자리를 쐐기형 섬으로(리드 서쪽 가운데·멤버 2+3 벤치), 리드 책상 구분, 통로·팻말·깔개 맞춤`

### Task B4: 마무리 점검

- [ ] **Step 1: impeccable 점검** — 이름표(리드·역할 밖), 기록 창 머리. P0·P1 0건, 휴리스틱 20/32 이상. P0·P1은 고친다.
- [ ] **Step 2: 스크린숏** — 개발 서버 `?demo=all`·앱 모드 960×608·480×320·1920×1009, 기록 창 열린 장면(SDD 작업 공간 `shots-B4/`).
- [ ] **Step 3: 전체 검사** — `pnpm format:check && pnpm turbo run typecheck lint test build --force`.
- [ ] **Step 4: 커밋**(고친 것이 있으면) — `fix(web): impeccable 점검 반영 — <요약>`

**B 끝:** `reviewer`·`security` 검수(security는 A — 계약·상태 기계 — 와 함께).

---

## 합친 확인 · ★② · 머지

- [ ] A·B를 합친 확인용 worktree(detached, `git merge --no-commit`)에서 전체 검사 → 데스크톱 `dist`로 설치판 교체.
- [ ] 설치판 실제 세션: 질문 창(AskUserQuestion) 말풍선, 기록 창 같은 명령 두 번 = 두 줄, 병렬 도구 중 승인 기다림 유지는 가짜 이벤트(127.0.0.1 POST, 실제 이벤트 모양)로, 바깥 연결 0, 기본 창·최대화 CPU·GPU 30초 평균.
- [ ] ★② 리포트: 리뷰·보안 결과, 스크린숏, 측정, 받아들인 한계(같은 이름 병렬 도구).
- [ ] 승인 뒤: A ff → push, B `git rebase main` → 검사 → ff → push, worktree·브랜치 정리, docs-writer.
