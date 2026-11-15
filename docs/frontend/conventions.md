# 프론트엔드 개발 컨벤션

화면 기술은 0단계에서 정했다([ADR 002](../adr/002-stage-0-stack.md)): **Vite 8 + React 19 SPA**, 렌더러는 **PixiJS 8**(2단계에서 설치, `pixi.js@^8.22.0`)을 `useEffect` 안에서 명령형으로 사용(`@pixi/react` 없이 — Pixi 자체 ticker가 렌더 루프). `pixi.js`는 `lib/render/pixi-renderer.ts` **한 파일에서만 import**한다(나머지 렌더 로직은 jsdom에서 단위 테스트되게). 화면 코드는 그 파일을 동적 `import()`로 불러 쓴다(`office-view.tsx`) — pixi는 별도 빌드 청크(약 256kB)로 빠진다. 아래는 그 결정과 기술과 관계없이 지키는 규칙이다.

의존성이 들고 온 Agent Skill은 연결하지 않는다 — `pnpm-workspace.yaml`의 `skills.dirs: []`와 `permissions.<패키지>.skills: false`로 끈다(`pixi.js`가 그 예 — 보안 S7, 새 의존성 승인 때 같이 확인하는 항목).

---

## 구조

- 라우트(페이지) 파일과 화면 코드를 나눈다. 화면별 코드는 `features/<화면>/`, 여러 화면이 같이 쓰는 UI는 `components/`, 로직은 `lib/`(렌더러는 `lib/render/`)에 둔다.
- 화면끼리는 서로 가져다 쓰지 않는다. 둘 이상이 쓰면 `components/`나 `lib/`로 옮긴다.
- 파일·폴더 이름은 kebab-case(`office-scene.ts`), 컴포넌트·타입 이름은 PascalCase(`OfficeScene`).
- 이벤트 타입은 `packages/shared`에서만 가져온다. 화면에서 이벤트 모양을 따로 정의하지 않는다.

## 앱 모드(데스크톱) — 3단계

- 데스크톱 앱(Electron) 안에서 열리면 전역에 `window.agentOffice`(`AgentOfficeBridge` — `readToken(): string`·`onVisibility(listener: (visible: boolean) => void): () => void`, `env.d.ts`에 선언)가 있다. `office-view.tsx`는 그 존재 여부로 **앱 모드**(`"app"`)와 **브라우저 모드**(`"browser"`)를 가른다.
- 앱 모드는 창 전체가 위 제목 표시줄 띠(`AppTitleBar`, 4단계)와 그 아래 사무실이다 — 화면 쪽 제목·연결 상태 줄·글 목록은 빼고, 연결이 끊기면 사무실 구석에 작은 "다시 연결 중"(`role="status"`)만 보인다. `body`의 기본 여백도 뺀다(`useNoBodyMargin`). 사무실 배율은 띠 아래 남는 영역 크기로 정한다.
- **제목 표시줄 띠**(`features/office/app-title-bar.tsx`, 4단계): 창 폭 전체 32px, 왼쪽 16px 뒤 16×16 아이콘(트레이 아이콘 "none" 픽셀 그대로 복사 — 새 그림 아님), 그 16px 뒤 제목("에이전트 사무실") `textContent`. 오른쪽 최소화·최대화·닫기 버튼은 Windows가 같은 색으로 그린다(Electron `titleBarStyle: "hidden"` + `titleBarOverlay`). 띠만 끌기 영역(`-webkit-app-region: drag`)이라 두 번 클릭(최대화/복원)·오른쪽 클릭(시스템 메뉴)은 Windows가 한다. 창이 포커스를 잃으면(`useSyncExternalStore` + `focus`·`blur`) 아이콘·제목 투명도 0.6. 3단계의 창 버튼 띠 피하기(Ruling 24, `navigator.windowControlsOverlay`로 겹치는 말풍선·이름표를 아래로 미는 방식, `overlay-titlebar.ts`)는 없앴다 — 창 크기 자체가 사무실 + 띠 32라 겹치지 않는다.
- `lib/office/ws-url.ts`가 브리지 유무로 `/ws` 주소를 만든다 — 브리지가 있으면 `readToken()` 값을 쿼리 `?token=`으로 붙이고, 그 함수가 던지면(예: preload 통신 실패) 토큰 없는 주소로 조용히 돌아간다(모듈 로드에서 화면이 죽지 않게 — 서버가 403으로 닫아 "연결 끊김"만 보인다). 개발 모드(브라우저, 브리지 없음)는 Vite 프록시가 대신 토큰을 안다.
- 창이 숨겨지면(main이 보내는 `onVisibility(false)`) 탭이 `document.hidden`일 때와 같게 렌더 루프(ticker)를 멈춘다.

## 상태

| 유형 | 위치 |
|---|---|
| 에이전트 목록·상태·말풍선 글 | WebSocket 메시지 → `lib/office/` 스토어 → 화면은 `useSyncExternalStore`로 필요한 값만 |
| 캐릭터 위치·걷기·애니메이션 프레임 | 렌더 루프가 직접 갖는다 |
| 패널 열림 같은 잠깐 상태 | `useState` |

금지:
- 캐릭터 위치·애니메이션 프레임을 React state에 두지 않는다. 매 프레임 바뀌는 값이 화면 전체를 다시 그리게 한다.
- 전역 상태 라이브러리(Redux·Zustand 등)는 사용자 승인 뒤에만.

### WebSocket 스토어(`lib/office/office-store.ts`)

React 밖의 순수 모듈. `subscribe`·`getSnapshot`은 함수 타입 프로퍼티로 선언해(메서드 축약형이 아님) 매 렌더 같은 레퍼런스를 돌려주고, 컴포넌트는 그대로 `useSyncExternalStore(store.subscribe, store.getSnapshot)`에 넘긴다 — 감싸는 화살표 함수를 새로 만들면 안정성이 깨져 렌더마다 구독이 풀렸다 다시 걸린다.

- **첫 구독 때 연결**, **마지막 구독 해제 뒤 200ms**(StrictMode 이중 마운트 흡수) 기다려 닫는다.
- **재연결은 `close` 이벤트에서만** 시작한다. 지연은 full jitter(`random() * min(30000, 500 * 2 ** n)`), 연결 뒤 **첫 메시지를 받으면** 시도 횟수를 0으로 되돌린다.
- 소켓을 바꿔 끼울 때 **버린(옛) 소켓의 이벤트는 무시**한다(`onopen`·`onmessage`·`onclose` 모두 `if (socket !== ws) return`) — 비동기로 늦게 오는 콜백이 최신 소켓 상태를 덮지 않게.
- 구독 해제 뒤 닫기 지연 타이머가 도는 동안 서버가 먼저 소켓을 닫았으면(소켓 `null`, 재연결 타이머도 없음), 다시 구독할 때 바로 새로 연결한다.
- `snapshot`은 agents를 통째로 바꾸고, `upsert`·`remove`는 기존 목록에 반영한다. 내용이 바뀔 때만 새 스냅샷 객체를 만든다.

### 화면 메시지 검사(`lib/office/screen-message-guard.ts`)

Zod 없이 손으로 쓴 타입 가드(화면 번들에 Zod를 넣지 않는다). 허용 값 목록은 `@agent-office/shared/screen`의 **상수 배열**(`STATUSES`·`ACTIVITIES`)을 값으로 `import`해서 쓴다 — 타입만 `import type`으로 쓰는 원칙의 예외다(Zod가 없는 상수 배열이라 번들 크기에 영향이 없다). `WaitingReason`은 shared에 상수 배열이 없어 여기 `Record<WaitingReason, true>`로 두고, 값을 빠뜨리면 컴파일이 깨지게 한다.

- 모양이 틀린 메시지는 `null`을 돌려줘 버린다. `snapshot`은 배열 원소 중 틀린 것만 걸러내고(`filter`), 전체를 버리지 않는다.
- 숫자 필드(`updatedAt`·`latencyMs`)는 `Number.isFinite`로 검사한다 — `NaN`·`Infinity`는 통과시키지 않는다.

### 글 목록 에러 경계(`features/event-list/event-list-error-boundary.tsx`)

`EventList`를 감싼다. 렌더링이 던지면 고정 문구("목록을 그리지 못했습니다. 새로 고침해 주세요.") 한 줄만 보여 준다 — 한 행 때문에 화면 전체가 하얗게 되지 않게.

## 픽셀아트 렌더링

- 그림을 키울 때 흐려지지 않게 한다 — 텍스처를 불러오기 전에 `TextureStyle.defaultOptions.scaleMode = 'nearest'`, `roundPixels: true`, CSS `image-rendering: pixelated`.
- 확대는 **기기 픽셀** 기준 정수 배율로만 한다(1×·2×·3×…, `fitDeviceScale` — `lib/render/scale.ts`) — Windows 125%·150%처럼 CSS 배율이 분수여도 기기 픽셀(backing store) 기준으로는 정수가 되어 픽셀아트가 번지지 않는다(3단계). `devicePixelRatio`는 변화 이벤트가 없어 `matchMedia('(resolution: …dppx)')`로 바뀜을 감지하고, 캔버스를 올려 둔 host는 기기 픽셀 경계에 맞춰 보정한다(`alignToDevicePixel`). 창이 1배보다 작으면 1배로 두고 넘치는 부분은 스크롤한다.
- `pixi-renderer.ts`는 맨 위에서 `import "pixi.js/unsafe-eval"`를 한다 — 데스크톱 앱의 CSP(`script-src`에 `unsafe-eval` 없음)에서도 WebGL 셰이더를 만들 수 있게 하는 Pixi 공식 방법(CSP를 풀지 않는다). pixi 전용 빌드 청크에만 들어가 번들 크기에 영향 없음(3단계).
- 캐릭터 텍스처는 `createTextureCache`(LRU, 상한 **512**)로 관리한다 — 안 쓰는 모습은 상한을 넘기면 오래 안 쓴 것부터 놓고(`Texture.destroy(true)`), 트레이 앱이 하루 종일 켜져 있어도 캐시가 무한정 쌓이지 않는다(3단계).
- 캐릭터·물건의 좌표는 정수 픽셀로 반올림해 그린다(번짐 방지).
- 렌더 루프는 하나만 둔다 — PixiJS의 ticker, `maxFPS = 12`. 탭이 안 보이면(`document.hidden`) 멈추고, 다시 보이면 이어 그린다.
- 타일 크기는 **16×16**. 캐릭터 틀은 20×26, 발 기준점(`CHARACTER_FOOT`)은 틀 안 `{10, 25}`.
- 짧은 활동은 도착한 뒤 최소 **600ms**는 보여 준다(`MIN_POSE_MS`) — 빠른 도구가 깜빡이지 않게. 그 사이 온 새 상태는 마지막 하나만 기억했다가 시간이 차면 적용한다. 걷는 중에 온 새 상태는 기다리지 않고 바로 목적지를 바꾼다. `waiting`은 이 최소 표시 시간을 무시하고 즉시 적용한다(2단계 캐릭터 감독 규칙).
- 패널(말풍선 바깥 UI) 스타일은 **CSS Modules**(Vite 내장, 의존성 없음).
- **그리는 순서**(아래가 앞): 앉은 캐릭터와 그 책상 모니터를 한 묶음(앉은 캐릭터 → 모니터, 고정 순서)으로 보고, 선·걷는 캐릭터와 함께 발 y 기준으로 정렬한다. 같은 y면 책상 묶음이 먼저다(모니터 아래끝 y가 좌석 y와 같아 y만으로는 안 갈리기 때문). 아이콘은 모든 캐릭터 위에 그린다(`scene-plan.ts`).
- 그리는 경로의 조회 함수(좌석·자세·아이콘 찾기 등)는 **모르는 key에 던지지 않는다** — 모르면 그리지 않을 뿐(`hidden`/건너뛰기)이어야 한다. 에러 경계가 사무실 전체를 내리면 반목표 1(기다림이 안 보임)을 키운다.
- 화면을 처음 열었을 때 모두가 문에서 줄지어 들어오지 않게, **서버의 첫 스냅샷을 받기 전에는** 캐릭터 상태 기계(감독)에 에이전트 목록을 넘기지 않는다 — WebSocket `onopen` 때의 빈 배열과 실제 `snapshot`의 배열은 참조가 다르므로 그 차이로 구분한다.
- **모니터 계약**: 캐릭터가 자기 책상이 있으면(앉아 있든, 다른 자리에 가 있든) 그 모니터는 지금 보여 줄 모습의 화면 값이고, 책상이 없으면 `null`이다. 빈 책상(아무도 안 앉음)의 모니터는 렌더러가 `off`로 그린다.

## 팀 구역과 역할(4단계)

- 사무실 논리 크기 **480×288**(타일 16×16). 팀 구역 4개(2×2) × 6자리(머리 1 + 멤버 5) = 24자리(`office-layout.ts`). 걷기 속도 **초당 4.5타일**(`WALK_TILES_PER_SEC`, `character-machine.ts`) — 넓어진 사무실에서 구역 들르기(도착 뒤 600ms 표시)가 다음 상태 전에 끝나게 한 값.
- 캐릭터는 **프로젝트**(서버가 보내는 `folder` — 저장소 이름, worktree·하위 폴더도 같이 묶는다, [백엔드 규칙](../backend/conventions.md)) 단위로 구역에 앉는다(`team-key.ts`). 같은 세션의 서브는 그 세션 메인의 팀을 따라간다 — 메인이 아직 안 보이면 자기 `folder`로 임시 배정했다가, 메인이 처음 보이는 순간 **한 번만** 그 팀으로 옮기고, 그 뒤 메인이 사라져도 유지한다.
- 구역 안 자리(`zone-seating.ts`): 자리 0(머리)은 가장 먼저 온 리드만 앉는다(없으면 비움). 나머지(1~5)는 먼저 온 멤버부터. 자리가 모자라면 기다림은 화면에서 사라지지 않는다 — 숨은 기다림만 보이는 멤버 중 가장 오래 조용한 사람과 자리를 바꾼다(**히스테리시스** — 바꾸는 계기는 숨은 쪽의 기다림뿐이라, 같은 목록이 순서만 바뀌어 와도 자리는 그대로).
- 구역 배정(`team-seating.ts`): 프로젝트가 구역 수(4)보다 많으면 뒤에 온 팀은 통째로 숨는다. 숨은 팀 중 기다림이 있는 팀만 가장 조용한 보이는 팀과 통째로 바뀐다 — 그 밖은 바뀌지 않는다. 밀려난 팀은 모든 캐릭터가 그 틱에 안 보이고(걷던 중·구역 칸·쉼 칸 모두), 다시 보이면 문에서 걸어 들어온다(`hideAtDoor`, `character-machine.ts`).
- **이름표는 역할**이다(`role.ts`) — 아이콘 + 짧은 글자, 왼쪽 정렬, 최대 폭 `28 × 배율` CSS px. 메인은 왕관·"리드". 서브는 `agentType`의 마지막 `:` 뒤를 소문자로 표에서 찾는다(`general-purpose`→망치·구현, `reviewer`/`code-reviewer`→안경·리뷰, `security`→방패·보안, `explore`→나침반·탐색, `plan`→삼각자·설계, `docs-writer`→책·문서) — 못 찾으면 반지 아이콘 + 원래 이름(그마저 없으면 "서브에이전트"). **작은 창(배율 2 미만)은 아이콘만**, 이름 글자는 숨긴다.
- **10분 쉬기**(`rest.ts`): 메인이 `done`·`idle`로 **벽시계** 기준 10분(`REST_AFTER_MS` = 600000ms) 조용하면 소파·카운터 칸(4개, `REST_SLOTS`)에서 쉰다. `updatedAt`이 벽시계보다 미래(시계 조정)면 쉬지 않는다. 새 이벤트가 오거나 기다림이 되면 바로 자기 자리로 돌아간다. 쉬던 팀이 밀려나면 칸이 풀려 다른 리드가 쓸 수 있다.
- **팻말·넘침 표시**(`overlay-signs.ts`): 구역 팻말에 프로젝트 이름을 `textContent`로 적는다(최대 폭 `(64 − 4) × 배율`쯤, 못 점 안쪽 기준). 숨은 멤버는 구역 칸에 `+N`(기다림이 숨어 있으면 `!+N`과 노랑), 숨은 팀은 문 옆 판에 `+N팀`(`!+N팀`). 팻말 글자는 배율 1에서 8px, 배율 2 이상이면 말풍선과 같은 12px이고, **늘 말풍선보다 위**(`z-index`)로 그려 아래 구역 머리 자리의 말풍선에 가려지지 않는다. 팻말·`+N`·`+N팀`은 작은 창(배율 2 미만)에서도 보인다(이름표와 다름).

## 말풍선

- **DOM 오버레이**(캐릭터 좌표에 맞춘 요소)에 **`textContent`만** 적는다. `innerHTML`·`dangerouslySetInnerHTML` 금지([보안 S5](../security/local-data.md#s5-화면에-그리기)). 캔버스(PixiJS) 위에 글자를 직접 그리지 않는다 — 한글 비트맵 글꼴은 11,172자라 비현실적이고, DOM 규칙 하나로 S5를 지킬 수 있다.
- 비밀값 가리기는 서버가 한다. 화면은 받은 글을 그대로(길이만 줄여) 그린다.
- 글이 빈 문자열이면 숨긴다. 단, 놓치면 안 되는 상태는 기본 문구를 보인다(`waiting` → "기다리는 중", `failed` → "막혔어요") — 고정 문자열이라 S5를 어기지 않는다.
- 가장자리(사무실 왼쪽·오른쪽 끝)의 캐릭터는 폭을 재지 않고 정렬 기준만 캐릭터 쪽 끝으로 바꾼다(`overlay-anchor.ts`) — 매 틱 레이아웃을 읽지 않으면서 사무실 밖으로 넘치지 않고 주인 근처에 머문다. 꼬리도 같은 쪽.
- `waiting`은 늘 맨 위(`z-index`)로 그린다. 그 밖은 발 y가 `z-index`라 아래쪽 캐릭터가 위.
- **작은 창(CSS 배율 2 미만) 말풍선**(3단계): 말풍선 최대 폭을 배율에 비례해 줄인다(`min(192, 사무실 CSS 폭 × 0.3)`), `waiting`·`failed` 말풍선만 보이고 그 밖(`working` 등)의 말풍선은 숨긴다 — 작은 사무실 창에서도 놓치면 안 되는 말풍선은 가려지지 않게.
- 기다림 말풍선은 **노랑**(진갈 테두리·굵은 글자), 막힘은 빨간 테두리, 끝남은 초록 테두리(`overlay.module.css`). 머리 위 아이콘·모니터 색도 같은 규칙.
- **겹침 피하기**(4단계, `bubble-layout.ts`): 보일 말풍선을 순위(기다림 0 > 막힘 1 > 리드 일함 2 > 멤버 일함 3 > 그 밖 4) → 먼저 보이던 쪽 → 최근 순으로 정렬하고, 각자 자리 후보를 **①가운데 ②오른쪽으로 펼침(start) ③왼쪽으로 펼침(end)** 차례로 시도해 이미 놓인 말풍선과 안 겹치는 첫 자리를 쓴다. 상자가 사무실 밖으로 나가는 후보는 버린다. 기다림은 자리가 다 겹쳐도 숨기지 않고 ① 자리를 쓴다(그 밖 순위는 겹치면 숨김). 글 폭은 글이 바뀔 때만 잰다(`text-measure.ts`, 결과를 (글, 상태) 쌍으로 512개까지 기억).

## 데모 모드

- 개발 서버에서만, 쿼리 `?demo=all`(여러 상태를 한 화면에) 또는 `?demo=cycle`(메인 하나가 상태·활동을 차례로 바꿈)로 들어간다. `import.meta.env.DEV`가 아니면 쿼리를 무시한다.
- `lib/office/demo-store.ts`는 `app.tsx`가 동적 `import()`로만 불러 **프로덕션 번들에 들어가지 않는다**.
- 데모 모드일 때는 연결 상태 줄에 "데모" 표시를 붙인다.
- 4단계부터 두 데모 모두 팀 장면을 보여 준다 — `?demo=all`은 구역 4개(보이는 팀 모두 급함) + 숨은 팀 2(하나는 기다림 → `!+2팀`) + 소파에서 쉬는 리드 하나, `?demo=cycle`은 메인 순환(14가지, `DEMO_CYCLE_LENGTH`) 위에 팀 바꾸기·쉬기 대본을 더한다. 기본 주기 **8000ms**(`createDemoStore`의 `periodMs`) — 넓어진 사무실에서 가장 먼 구역까지 걷는 시간 + 표시 600ms를 더한 값.

## 글 목록 묶기·정렬(`features/event-list/event-list.tsx`)

2단계부터는 사무실 화면 아래 접힌 `<details>`(기본 닫힘, 요약 "글 목록")로 들어간다 — 사무실이 그리지 못한 7번째 너머 캐릭터, 스크린리더용 텍스트 대안, 디버깅 용도.

- 세션(`sessionId`)별로 묶는다. 묶음 제목(`folder` — 4단계부터 프로젝트 이름·브랜치)은 **메인 행**(`agentId === null`)에서 가져오고, 메인 행이 없으면 그 세션의 첫 행에서 가져온다.
- 묶음 안 행, 묶음 자체 모두 **기다림(`waiting`)이 있는 쪽이 위**로 가게 정렬한다(안정 정렬 — `waiting` 여부가 같으면 원래 순서를 유지한다).
- 행의 상태 칸은 `waiting`일 때만 굵게(`<strong>`) 그린다.

## 바깥 자원

- 글꼴·그림·스크립트는 저장소에 넣고 번들한다. 외부 CDN·분석 스크립트 금지([보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기)).
- 새 에셋은 [에셋 출처 대장](../operations/asset-provenance.md)에 먼저 적는다. example-repo 저장소의 에셋은 쓰지 않는다.

## 코드

- TypeScript strict, `any` 금지.
- `src/`에는 Node 타입·전역이 들어가지 않는다 — `vite.config.ts` 같은 설정 파일은 별도 `tsconfig.node.json`으로 나누고, 루트 ESLint의 `globals.node`도 web `src/`에서 뺀다.
