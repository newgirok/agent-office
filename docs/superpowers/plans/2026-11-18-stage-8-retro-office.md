# 8단계 90년대 사무실 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 방 밖 빈 어둠을 없애고, 사무실을 1990년대 닷컴 초창기 감성으로 바꾸고, 역할을 실루엣·직함으로 분명히 하고, 글꼴을 IBM Plex Sans KR로 바꾼다.

**Architecture:** 모두 `apps/web`. 3D는 기존 three.js 렌더러(`lib/render3d`)에 코드 도형(인스턴싱·병합)을 더하고 쓰지 않는 Kenney 모델을 뺀다. 오버레이(이름표·아이콘)는 `lib/render`, 글꼴은 정적 WOFF2 + CSS `@font-face` + 팻말 텍스처.

**Tech Stack:** TypeScript strict, three.js(있는 것), React, Vitest, playwright 스크린숏.

**Spec:** `docs/superpowers/specs/2026-11-18-stage-8-retro-office-design.md` (시제품 참고: 브랜치 `spike/stage-8` — 코드는 참고만, 그대로 옮기지 않는다)

## Global Constraints

- 새 의존성 없음. 새 에셋은 **글꼴 IBM Plex Sans KR(OFL)** 하나 — Task 5에서 출처 대장에 먼저 적는다. 3D 모델 파일 추가 없음(코드 도형).
- 바깥 요청 0(글꼴도 저장소 파일만), 디스크/`localStorage` 기록 없음, 글은 텍스트로만(S5).
- 상태색(노랑·빨강·초록)이 팔레트와 구분된다. 색은 팀·상태에만(역할 단서는 실루엣·무채색 톤).
- 길·통로: 사람이 가구를 뚫고 걷지 않음, 세로 통로 여유 ≥ 캐릭터 반폭 6px, 모든 자리가 문에서 닿음(기존 `office-props`·`office-paths` 테스트 그대로 통과).
- 이름표·말풍선: 960×608·480×320·1920×1009에서 잘리지 않고, 7단계 겹침 피하기 규칙이 그대로 통과.
- 같은 모양·재질 도형은 인스턴싱·병합(그리기 호출이 캐릭터·책상 수만큼 늘지 않음). 성능: 7단계 대비 +20% 이내(설치판이 막히면 headless 상대 비교).
- 파일·폴더 kebab-case, `any` 금지, 파일 250줄 넘기지 않기. 커밋 `type(scope): 한국어 요약 — 세부`, `Co-Authored-By` 없음. docs는 출처 대장(Task 5)만 고치고 나머지는 머지 뒤 docs-writer.

## Review Focus

1. 창을 아주 넓거나(1920×420) 좁게(480×320) 바꿔도 방 밖이 빈 배경색으로 비지 않는다 — Task 1 테스트.
2. 글꼴 파일을 못 불러와도(손상·차단) 시스템 글꼴로 글이 보이고 팻말이 빈칸이 되지 않는다 — Task 5 테스트.
3. 칸막이·소품을 넣은 뒤에도 쉬기·회의·자료실 칸까지 걸어가는 길이 막히지 않는다 — Task 2 테스트.
4. 모자를 쓴 캐릭터가 걷기·앉기·퇴장 애니메이션 중에도 모자가 머리를 따라간다(떨어지거나 남지 않음) — Task 4 테스트.
5. 표 밖 역할(`custom-worker`)은 모자 없이 원래 이름이 보인다 — Task 4 테스트.

---

### Task 1: 건물 바닥으로 여백 채우기 · 벽 두께 · 비네트 · 빛·팔레트 바탕

**Files:** `apps/web/src/lib/render3d/room.ts`, `apps/web/src/lib/render/view-fit.ts`(맞춤 여백), `apps/web/src/lib/render3d/three-renderer.ts`(빛), `apps/web/src/features/office/office-view.module.css`(비네트 층) — 커지면 `room-floor.ts` 등으로 나눔.

- [ ] **Step 1: 실패하는 테스트**
  - 건물 바닥 판이 모든 창 비율(960×608, 480×320, 1920×1009, 1920×420)에서 카메라 절두체 네 모서리를 덮는다(바닥 판 범위 ⊇ 화면 모서리의 바닥 투영).
  - 남·동쪽 벽 높이 < 북·서쪽 벽 높이, 벽 두께 > 0.
  - 맞춤: 같은 창 크기에서 방이 7단계보다 크게 보이되(배율 ↑), 이름표·말풍선 최상단·최하단 안전 여백이 사무실 영역 안.
  - 비네트는 CSS 층(`pointer-events: none`), 3D 장면에 화면 전체 투명 판이 없다.
  - 빛: 주광 색이 차가운 흰빛 범위, 보조광 세기 조정(값은 설계 팔레트·빛 레시피).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- room view-fit three-renderer office-view` FAIL.
- [ ] **Step 3: 구현** — 카펫 타일은 코드 캔버스 텍스처(이미지 파일 없음, 방 안 그레이지 `#9B9388`, 건물 바닥은 더 어둡게).
- [ ] **Step 4: 확인** — web test 전체 PASS, `?demo=all` 앱 모드 4크기 스크린숏(SDD 작업 공간 `shots-T1/`).
- [ ] **Step 5: 커밋** — `feat(web): 방 밖을 건물 바닥으로 채움 — 벽 두께·남동 낮은 벽·CSS 비네트·형광등 빛·그레이지 카펫`

### Task 2: 90년대 가구 — 문짝 책상 · CRT · 칸막이 · 소품

**Files:** 새 `apps/web/src/lib/render3d/retro-desks.ts`·`retro-props.ts`(도형·인스턴싱), `office-props.ts`(배치), `monitor-screens.ts`(상태 불빛 → CRT 뒷면), `furniture.ts`·`asset-manifest.ts`(안 쓰는 Kenney 모델 빼기·남는 것 다시 칠하기), 필요하면 `office-layout.ts`(칸막이·소품 자리)·`office-paths.ts`.

**Interfaces:** 상태 불빛 계약(`monitor` — 6단계 "카메라에서 보이는 면")은 그대로, 위치만 CRT 뒷면.

- [ ] **Step 1: 실패하는 테스트**
  - 책상마다 문짝 상판 1 + 다리 4, 상판 위 패널 돌출 2(모델 구성 검사), 리드 ㄱ자 책상은 문짝 둘.
  - 책상마다 CRT·본체·키보드, 상태 불빛 평면이 CRT 뒷면(카메라 쪽)에 있고 노트북 모델은 로드 목록에 없다.
  - 칸막이: 팀 구역 둘레, 윗단 색 = `TEAM_COLORS[zone]`, 틈(출입구)이 길 간선과 만난다.
  - 소품(캐비닛·냉온수기·화이트보드·상자)과 칸막이가 길 간선·문·구역 칸·쉼 칸을 막지 않고 서로·책상과 겹치지 않는다(기존 막기·겹침 테스트에 새 발자국을 넣어 그대로 통과).
  - 그리기 호출: 같은 도형은 인스턴스 하나(책상 24개 → 상판 InstancedMesh 1 등).
  - 팀장 의자: 높은 등받이 + 좌판·팔걸이 도형(빈 의자도 의자 모양).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- office-props monitor-screens furniture asset-files office-paths path` FAIL.
- [ ] **Step 3: 구현** — 팔레트는 설계 §3. 960에서 문짝 패널 두 칸이 보이도록 돌출을 과장.
- [ ] **Step 4: 확인** — web test 전체 PASS, `?demo=all`·`?demo=cycle` 스크린숏(앱 960×608·1920×1009, 걷는 장면 포함, `shots-T2/`): 문짝 패널이 보임, CRT 뒤 상태색 셋 구분, 걷는 사람이 가구를 뚫지 않음.
- [ ] **Step 5: 커밋** — `feat(web): 90년대 사무실 가구 — 문짝 책상·베이지 CRT·팀 색 칸막이·캐비닛·냉온수기·화이트보드·상자, 노트북 빼기`

### Task 3: 역할 — 직함 · 이름표 칸 · 아이콘 크기

**Files:** `apps/web/src/lib/render/role.ts`, `lead-label.ts`, `overlay-label.ts`(칸 40), `overlay-icon.ts`·`overlay.module.css`(아이콘 크기 — 작은 창은 지금 크기)

- [ ] **Step 1: 실패하는 테스트**
  - 직함: 리드 `팀장`, `general-purpose` `개발자`, `reviewer`/`code-reviewer` `리뷰어`, `security` `보안 담당`, `explore` `조사원`, `plan` `설계자`, `docs-writer` `문서 담당`; 표 밖은 원래 이름(7단계 44칸 규칙 그대로); 같은 구역 리드 둘은 브랜치 꼬리 또는 `팀장 N`.
  - 보통 이름표 칸 `LABEL_MAX_LOGICAL` = 40, `보안 담당`이 줄임 없이 들어감(측정 가짜로).
  - 아이콘: 보통·큰 창에서 커지고, 작은 창 단계는 지금 크기(CSS 테스트로 묶기).
  - 7단계 겹침 피하기·리드 구역 통일 테스트 그대로 통과(칸 폭 바뀐 값으로).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- role lead-label overlay-label overlay-css bubble-layout` FAIL.
- [ ] **Step 3: 구현**
- [ ] **Step 4: 확인** — web test 전체 PASS, 960×608·480×320 스크린숏(`shots-T3/`): 이름표가 잘리지 않고 이웃과 덮이지 않음.
- [ ] **Step 5: 커밋** — `feat(web): 역할 이름표를 직함으로 — 팀장·개발자·리뷰어·보안 담당·조사원·설계자·문서 담당, 칸 40, 아이콘 크기`

### Task 4: 역할 모자 — 코드 도형 · 인스턴싱

**Files:** 새 `apps/web/src/lib/render3d/role-hats.ts`, `character-view.ts`(머리 뼈에 붙임), `character-pool.ts`(필요 시), `three-renderer.ts`(역할 전달)

**Interfaces:** 캐릭터 프레임의 역할 값은 `role.ts`의 역할 키를 쓴다(새 계약 없음).

- [ ] **Step 1: 실패하는 테스트**
  - 역할별 모자: `개발자` 헤드폰, `보안 담당` 경비 모자, `조사원` 탐험 모자, `설계자` 안전모, `문서 담당` 베레모, `리뷰어` 단서(빌더가 고른 것), 리드·표 밖 역할은 없음(Review Focus 5).
  - 모자가 머리 뼈의 자식이라 걷기·앉기·퇴장 클립 중 머리를 따라간다(뼈 월드 위치와 모자 월드 위치 차이가 클립 내내 일정 — Review Focus 4). 캐릭터가 풀로 돌아가면 모자도 떨어진다.
  - 같은 모자 모양끼리 기하·재질 공유(캐릭터 수가 늘어도 새 기하·재질을 만들지 않음).
  - 모자 색은 무채색·재질 톤(팀 색·상태색과 겹치지 않음 — 색 값 검사).
- [ ] **Step 2: 실패 확인** — `pnpm --filter @agent-office/web test -- role-hats character-view character-pool` FAIL.
- [ ] **Step 3: 구현** — 판정(설계 §4): 960×608에서 모자 실루엣을 단색으로 칠해 나란히 놓아도 서로 구분(스크린숏 비교 이미지를 작업 공간에).
- [ ] **Step 4: 확인** — web test 전체 PASS, `?demo=all`·`?demo=cycle` 960×608·1920×1009 스크린숏과 단색 실루엣 비교(`shots-T4/`).
- [ ] **Step 5: 커밋** — `feat(web): 역할 모자 — 개발자 헤드폰·보안 경비 모자·조사원 탐험 모자·설계자 안전모·문서 베레모·리뷰어 <단서>, 기하·재질 공유`

### Task 5: 글꼴 — IBM Plex Sans KR (🔴 새 에셋)

**Files:** `docs/operations/asset-provenance.md`(먼저), 새 `apps/web/src/assets/fonts/`(WOFF2 서브셋 Regular·SemiBold + `OFL.txt`), 새 `apps/web/src/styles/fonts.css`(또는 기존 진입 CSS), `apps/web/src/lib/render/overlay-font.ts`(`OVERLAY_FONT_FAMILY`), 각 `*.module.css`의 `font-family`, `apps/web/src/lib/render3d/sign-face.ts`(팻말 텍스처는 글꼴 로드 뒤), CSP가 글꼴 출처를 막지 않는지(`self`).

- [ ] **Step 1: 출처 대장에 먼저 적기** — 이름·버전·공식 출처 URL·라이선스(SIL OFL 1.1)·서브셋 범위(KS X 1001 한글 2,350 + 라틴·기본 기호)·서브셋 방법(저장소 밖 도구)·파일 크기·SHA-256.
- [ ] **Step 2: 실패하는 테스트**
  - `OVERLAY_FONT_FAMILY`와 모든 화면 CSS `font-family`가 `"IBM Plex Sans KR"`로 시작하고 시스템 글꼴 대체가 뒤에 있다(CSS 테스트로 묶기).
  - `@font-face`의 `src`가 저장소 안 상대 경로뿐(`http`·`//` 없음), `font-display: swap`.
  - 글꼴 파일 존재·크기 상한(합계 1.5MB 이하)·`OFL.txt` 존재(`asset-files` 테스트 방식).
  - 팻말: 글꼴 로드를 기다린 뒤 그리고, 로드가 실패해도 대체 글꼴로 그린다(Review Focus 2 — `document.fonts.load` 거부 가짜).
- [ ] **Step 3: 실패 확인** — `pnpm --filter @agent-office/web test -- overlay-css sign-face asset-files fonts` FAIL.
- [ ] **Step 4: 구현** — 기다림·막힘 굵은 글은 SemiBold.
- [ ] **Step 5: 확인** — web test 전체 PASS, build 산출물에 WOFF2가 들어가고 바깥 URL 없음(빌드 결과 grep), 960×608 스크린숏(`shots-T5/`)·글꼴 견본.
- [ ] **Step 6: 커밋** — `feat(web): 글꼴 IBM Plex Sans KR — OFL, 한글 2,350자 서브셋 WOFF2 저장소 번들, 팻말은 글꼴 로드 뒤 그림` (출처 대장 커밋은 `docs(docs): …`로 따로 먼저)

### Task 6: 마무리 점검

- [ ] **Step 1: impeccable** — 새 팔레트·문짝 책상·칸막이·이름표·모자·글꼴. P0·P1 0건, 휴리스틱 20/32 이상.
- [ ] **Step 2: 스크린숏** — 브라우저·앱 960×608·480×320·1920×1009·1920×420, 기록 창 열린 장면, 7단계와 전후 비교(`shots-T6/`).
- [ ] **Step 3: 성능** — headless 상대 비교(7단계 main vs 8단계, 960×608·1920×1009, 번갈아 3회) +20% 이내.
- [ ] **Step 4: 전체 검사** — `pnpm format:check && pnpm turbo run typecheck lint test build --force`.
- [ ] **Step 5: 커밋**(고친 것이 있으면) — `fix(web): impeccable 점검 반영 — <요약>`

**끝:** `reviewer`·`security`(글꼴 에셋·CSP·바깥 요청) 검수 → 최종 리뷰 → 설치판 교체·실제 세션 → ★② → 머지 → docs-writer(안 쓰는 Kenney 모델 파일·대장 정리 포함).
