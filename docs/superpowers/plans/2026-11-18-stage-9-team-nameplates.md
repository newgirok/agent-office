# 9단계 팀 명판 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 색 발판을 빼고, 팀 이름을 구역 앞 칸막이의 90년대 검정 각인 명판으로 보인다.

**Architecture:** `apps/web` 3D(`lib/render3d`)와 배치(`lib/render/office-layout.ts`·`partition-layout.ts`)만. 명판 글은 지금 팻말 텍스처 방식(`sign-face.ts`·`sign-boards.ts`) 그대로.

**Tech Stack:** TypeScript strict, three.js(있는 것), Vitest, playwright 스크린숏.

**Spec:** `docs/superpowers/specs/2026-11-18-stage-9-team-nameplates-design.md` (시제품: 브랜치 `spike/stage-9` 74870ef — 참고만)

## Global Constraints

- 새 의존성·새 에셋 없음(코드 도형·기존 글꼴), 바깥 요청 0, 디스크 기록 없음, 글은 텍스트·캔버스 `fillText`로만.
- 팀 색 표(`TEAM_COLORS`)는 그대로, 팀 색은 칸막이 윗단 띠와 명판 아래 띠에만. 명판 바탕은 검정, 글자 흰색, 라틴 대문자.
- 960×608 1배에서 명판 대문자 높이 ≥ 7 CSS px. 긴 이름은 가운데 줄임.
- 길·통로: 새 앞 칸막이 포함 사람이 가구를 뚫지 않음, 통로 여유 ≥ 6px, 모든 자리·칸이 문에서 닿음.
- 이름표·말풍선이 잘리거나 서로 덮어 못 읽지 않음(7단계 규칙 그대로). 성능: 8단계 대비 +20% 이내(headless 상대 비교).
- 파일 250줄 이하, kebab-case, `any` 금지, 커밋 `type(scope): 한국어 요약 — 세부`, `Co-Authored-By` 없음. docs는 머지 뒤 docs-writer.

## Review Focus

1. 숨은 멤버가 있고 그중 기다림이 있을 때 `!+N` 노란 카드가 960×608에서 보인다 — Task 1 테스트·스크린숏.
2. 프로젝트 이름이 한글·긴 이름·숫자만일 때 명판이 깨지지 않는다(대문자는 라틴만, 가운데 줄임) — Task 1 테스트.
3. 앞 칸막이가 생겨도 쉬기·회의·자료실·문까지 가는 길이 막히지 않는다 — Task 1 테스트.
4. 빈 구역은 명판·카드가 숨는다(5단계 규칙 그대로) — Task 1 테스트.
5. 글꼴이 늦게 와도 명판이 대체 글꼴로 먼저 그려지고 글꼴이 오면 다시 그려진다(8단계 규칙) — 기존 테스트 유지.

---

### Task 1: 깔개 빼기 · 앞 칸막이 · 검정 각인 명판 · `+N` 카드 · `+N팀` 판

**Files:** `apps/web/src/lib/render3d/zone-rugs.ts`(빼기 — 쓰는 곳 정리), `partition-layout.ts`(앞 칸막이), `apps/web/src/lib/render/office-layout.ts`(`ZONE_SIGNS`·`SIGN_SIZE` 등 명판 자리·크기), `apps/web/src/lib/render3d/sign-boards.ts`·`sign-face.ts`(명판·카드·판 모양과 면 그리기), 관련 테스트.

- [ ] **Step 1: 실패하는 테스트**
  - 깔개 메시가 장면에 없다(구역 수와 무관하게 0).
  - 앞 칸막이: 구역마다 카메라 쪽 칸막이 하나, 윗단 색 = `TEAM_COLORS[zone]`, 기존 막기·겹침·통로·도달 테스트에 새 발자국을 넣어 그대로 통과.
  - 명판: 앞 칸막이 앞면(카메라 쪽 법선)·윗단 높이, 바탕 검정·글자 흰색, 아래 띠 = 팀 색.
  - 면 글: 라틴 소문자 → 대문자(`demo-pricing` → `DEMO-PRICING`), 한글·숫자 그대로, 긴 이름 가운데 줄임(지금 함수 재사용), 빈 구역은 판·카드 숨김.
  - `+N`·`!+N` 카드: 숨은 멤버 수·기다림에 따라 흰/노랑, 없으면 숨김. 면 값이 같으면 다시 그리지 않음(5·6단계 규칙).
  - 크기 판정: 960×608 맞춤에서 명판 대문자 높이 ≥ 7 CSS px(투영 계산 테스트).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web exec vitest run zone-rugs partition sign office-layout office-props office-paths path` FAIL.
- [ ] **Step 3: 구현**
- [ ] **Step 4: 확인** — web test 전체 PASS, `?demo=all` 앱 960×608·480×320·1920×1009 스크린숏과 한 구역 확대(SDD 작업 공간 `shots-T1/`).
- [ ] **Step 5: 커밋** — `feat(web): 팀 색 발판 빼고 90년대 검정 각인 명판 — 앞 칸막이, 대문자 흰 글자·팀 색 띠, +N 카드, +N팀 판`

### Task 2: 마무리 점검

- [ ] **Step 1: impeccable** — 명판·칸막이·바닥. P0·P1 0건, 휴리스틱 20/32 이상.
- [ ] **Step 2: 스크린숏** — 앱·브라우저 960×608·480×320·1920×1009, 8단계와 전후 비교(`shots-T2/`).
- [ ] **Step 3: 성능** — headless 상대 비교(main vs 브랜치, 960×608·1920×1009, 번갈아 3회) +20% 이내.
- [ ] **Step 4: 전체 검사** — `pnpm format:check && pnpm turbo run typecheck lint test build --force`.
- [ ] **Step 5: 커밋**(고친 것이 있으면) — `fix(web): impeccable 점검 반영 — <요약>`

**끝:** `reviewer`·`security` 검수 → 최종 리뷰 → 설치판 교체 → ★② → 머지 → docs-writer.
