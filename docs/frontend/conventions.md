# 프론트엔드 개발 컨벤션

화면 기술은 0단계에서 정했다([ADR 002](../adr/002-stage-0-stack.md)): **Vite 8 + React 19 SPA**. 렌더러는 5단계부터 **three.js r187**(`three@^0.187.0`, [ADR 004](../adr/004-stage-5-three-renderer.md) — 4단계까지는 PixiJS 8 픽셀아트)을 React 밖에서 명령형으로 쓴다. `three`·`three/addons/*`는 **`lib/render3d/` 안에서만** import하고, 화면 코드는 `render3d/three-renderer.ts`를 동적 `import()`로만 부른다(`office-view.tsx`) — three는 별도 빌드 청크(약 661kB, gzip 약 169kB)로 빠진다. 아래는 그 결정과 기술과 관계없이 지키는 규칙이다.

의존성이 들고 온 Agent Skill은 연결하지 않는다 — `pnpm-workspace.yaml`의 `skills.dirs: []`로 끈다(패키지별 `permissions.<패키지>.skills: false`도 쓸 수 있다 — 2단계 `pixi.js`에 썼고 5단계에서 pixi와 함께 뺐다, `three`에는 `SKILL.md`가 없다. 보안 S7, 새 의존성 승인 때 같이 확인하는 항목).

---

## 구조

- 라우트(페이지) 파일과 화면 코드를 나눈다. 화면별 코드는 `features/<화면>/`, 여러 화면이 같이 쓰는 UI는 `components/`, 로직은 `lib/`에 둔다 — 감독·배치·투영·오버레이는 `lib/render/`(렌더러를 모른다), three를 쓰는 렌더러는 `lib/render3d/`.
- 화면끼리는 서로 가져다 쓰지 않는다. 둘 이상이 쓰면 `components/`나 `lib/`로 옮긴다.
- 파일·폴더 이름은 kebab-case(`office-scene.ts`), 컴포넌트·타입 이름은 PascalCase(`OfficeScene`).
- 이벤트 타입은 `packages/shared`에서만 가져온다. 화면에서 이벤트 모양을 따로 정의하지 않는다.

## 앱 모드(데스크톱) — 3단계

- 데스크톱 앱(Electron) 안에서 열리면 전역에 `window.agentOffice`(`AgentOfficeBridge` — `readToken(): string`·`onVisibility(listener: (visible: boolean) => void): () => void`, `env.d.ts`에 선언)가 있다. `office-view.tsx`는 그 존재 여부로 **앱 모드**(`"app"`)와 **브라우저 모드**(`"browser"`)를 가른다.
- 앱 모드는 창 전체가 위 제목 표시줄 띠(`AppTitleBar`, 4단계)와 그 아래 사무실이다 — 화면 쪽 제목·연결 상태 줄·글 목록은 빼고, 연결이 끊기면 사무실 구석에 작은 "다시 연결 중"(`role="status"`, 11px)만 보인다. `body`의 기본 여백도 뺀다(`useNoBodyMargin`). 사무실 맞춤(`fitView`)은 띠 아래 남는 영역 크기로 정한다.
- **제목 표시줄 띠**(`features/office/app-title-bar.tsx`, 4단계): 창 폭 전체 32px, 왼쪽 16px 뒤 16×16 아이콘(트레이 아이콘 "none" 픽셀 그대로 복사 — 새 그림 아님), 그 16px 뒤 제목("에이전트 사무실") `textContent`. 글꼴은 `"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif` — 8단계에 다른 화면 글은 IBM Plex Sans KR로 바꿨지만 제목 띠(`.title`·`.chip`)는 창 테두리라 Windows 제목 표시줄 지침대로 둔다([글꼴](#글꼴8단계), `app-title-bar-css.test.ts`가 묶음). 오른쪽 최소화·최대화·닫기 버튼은 Windows가 같은 색으로 그린다(Electron `titleBarStyle: "hidden"` + `titleBarOverlay`). 띠만 끌기 영역(`-webkit-app-region: drag`)이라 두 번 클릭(최대화/복원)·오른쪽 클릭(시스템 메뉴)은 Windows가 한다. 창이 포커스를 잃으면(`useSyncExternalStore` + `focus`·`blur`) 아이콘·제목 투명도 0.6. 3단계의 창 버튼 띠 피하기(Ruling 24, `navigator.windowControlsOverlay`로 겹치는 말풍선·이름표를 아래로 미는 방식, `overlay-titlebar.ts`)는 없앴다 — 창 크기 자체가 사무실 + 띠 32라 겹치지 않는다.
- `lib/office/ws-url.ts`가 브리지 유무로 `/ws` 주소를 만든다 — 브리지가 있으면 `readToken()` 값을 쿼리 `?token=`으로 붙이고, 그 함수가 던지면(예: preload 통신 실패) 토큰 없는 주소로 조용히 돌아간다(모듈 로드에서 화면이 죽지 않게 — 서버가 403으로 닫아 "연결 끊김"만 보인다). 개발 모드(브라우저, 브리지 없음)는 Vite 프록시가 대신 토큰을 안다.
- 창이 숨겨지면(main이 보내는 `onVisibility(false)`) 탭이 `document.hidden`일 때와 같게 그리기 루프(`ticker`)를 멈춘다.
- **모아 보기**(5단계, `lib/office/office-summary.ts`): 제목 뒤에 상태 칩 — `기다림 N`(노랑) · `막힘 N`(빨강) · `숨은 팀 N`(숨은 팀에 기다림이 있으면 노랑 테두리 + `숨은 팀 N(기다림)`). 0인 칩은 없다. 칩은 클릭 없는 React 텍스트라 띠의 끌기·두 번 클릭·오른쪽 클릭은 그대로다. 칩을 담는 `<span role="status">`는 칩이 0개여도 늘 있다 — 알림은 수가 바뀔 때만 나고(React가 같은 값이면 DOM을 안 바꿈), 그 변화가 이 화면이 알려야 할 정보라 WAI-ARIA `status`(중요하지만 급하지 않은 상태 변화)의 용도에 맞는다고 봤다(시끄러우면 `aria-live="off"` 한 줄로 끈다). 숨은 팀 수는 장면이 보드 값이 바뀔 때만 알린다(`onHiddenTeams` — 틱마다 React 렌더가 돌지 않게).
- **작은 창 칩**(6단계, `app-title-bar.module.css`): 칩 영역(`.summary`, `flex: 1 1 0%`)이 컨테이너 쿼리 기준이다. 240px 이하면(8단계 — 7단계까지 200, 새 글꼴로 480 창 칩 영역이 넓어져 긴 글이 남아 잘렸다. IBM Plex Sans KR로 잰 긴 글 셋(두 자리 수) 약 224px보다 크게. 제목 띠가 Segoe UI Variable로 돌아간 지금은 여유) 모든 칩이 짧은 글(`!N`·`×N`·`+N팀`·`!+N팀`, `SummaryPart.short`), 60px 이하면 기다림 칩만 남는다 — 기다림 칩은 어느 단계에서도 숨지 않는다. 칩마다 긴 글·짧은 글 span 둘을 두고, 짧은 글은 `aria-hidden`, 짧은 글 단계의 긴 글은 눈에만 숨겨 화면 읽기 도구는 늘 긴 글을 읽는다(역할 없는 span의 `aria-label`은 무시되므로 쓰지 않는다). 480×320(앱 최소 창, 칩 영역 약 191px)은 짧은 글 단계이고, 60px 단계는 실제 앱 최소 폭에서는 닿지 않는 방어 단계다. 문턱은 `app-title-bar-css.test.ts`가 묶는다. 호버 `title`(긴 글)은 짧은 글 span에만 단다(7단계) — 긴 글 단계에서는 짧은 글이 `display: none`이라 같은 말 툴팁이 뜨지 않는다.
- **창 제목**(`document.title`, `windowTitle`): 기다림·막힘이 있으면 `(기다림 3 · 막힘 1) 에이전트 사무실`, 없으면 `에이전트 사무실`. 기준 이름은 앱 모드 `에이전트 사무실`(제목 띠와 같은 값), 브라우저 모드 `agent-office`. Electron이 페이지 제목을 창 제목으로 따라 써 작업 표시줄·Alt+Tab에도 보인다(desktop 코드 변경 없음). 브라우저 모드는 연결 상태 줄 뒤에 같은 요약 글을 붙인다(`연결됨 · 기다림 3 · 막힘 1 · 숨은 팀 2`).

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

## 3D 렌더링(5단계)

- **렌더러 경계**: `three`·`three/addons/*`는 `lib/render3d/` 안에서만 import한다. `lib/render/`(감독·팀 배정·쉬기·말풍선 배치·투영 계산·오버레이)는 `render3d`를 import하지 않는다. `render3d` 밖에서 `render3d`를 정적 import(타입 포함)하는 것도 막는다 — 장면은 렌더러 계약(`lib/render/office-renderer.ts`의 `OfficeRenderer` — `draw`·`setBoard`·`setViewport`·`ticker`·`destroy`)만 안다. 셋 다 ESLint `no-restricted-imports`(`eslint.config.js`)가 막는다. three 객체 테스트는 jsdom에서 WebGL 없이 돌고, `WebGLRenderer`는 테스트하지 않고 스크린숏으로 본다.
- **좌표**: 4단계 논리 좌표(480×288, 타일 16)를 바닥 평면 그대로 쓴다 — 월드 x = 논리 x / 16, 월드 z = 논리 y / 16, y는 높이(`worldOf`). 그래서 감독·길 찾기·팀 배정·쉬기는 바뀌지 않았다. 높이 값(책상·좌판·머리·`+N팀` 판·벽)은 `lib/render/world-heights.ts` 한 곳에 둔다 — 렌더러가 모델을 맞추는 값과 오버레이가 기준점을 잡는 값이 같아야 해서.
- **창에 꽉 차게**(`lib/render/view-fit.ts`): 직교 카메라가 방향 `normalize(1, 0.86, 1)`에서 방 상자(바닥 30×18 윗면 y 0부터 벽 높이까지, 둘레는 벽 두께 `ROOM.wallThickness` 0.22)를 내려다본다. 8단계부터 받침·여유 배율(`FIT_PADDING`)은 없고, 맞춤의 하한은 **말풍선·이름표가 뻗는 px**(`OVERLAY_REACH` — 머리 위 점에서 위로 58: 아이콘 자리 + 느낌표 + 기다림 말풍선, 발 점에서 아래로 18: 상태 테두리 이름표)다. 모든 길 노드·구역 칸·쉼 칸에 선 머리와 발, 책상에 앉은 머리에서 그 px까지 높이 안에 드는 가장 큰 배율로 맞추고, 내용(방 상자 ∪ 말풍선·이름표 자리)을 세로 가운데에 둔다(카메라가 보는 점 `fit.target`을 화면 위 축으로 옮김). 가로는 방 상자 가운데. 말풍선 자리조차 안 드는 아주 낮은 창은 방만 맞춘다. 실제 오버레이와 맞는지는 `view-fit-safe.test.ts`가 본다. 방 밖은 건물 바닥이 창 끝까지 잇고([90년대 사무실](#90년대-사무실8단계)), 그 너머·렌더러가 뜨기 전에만 `ROOM_BACKGROUND` `#3a3935`(CSS 사무실 영역 배경과 같은 값)가 보인다. 레터박스 띠는 없다. `fitView`는 three를 모르는 계산이고, `render3d/camera-rig.ts`가 같은 값을 three 카메라에 넣는다(`camera-rig.test.ts`가 두 투영이 같은지 본다). 사무실 영역 크기(`ResizeObserver`)나 `devicePixelRatio`(`matchMedia`)가 바뀌면 다시 맞춘다.
- **그리기 루프는 하나** — `render3d/frame-loop.ts`(rAF, **30fps 상한** `MAX_FPS`). 탭이 `document.hidden`이거나 앱 브리지가 `onVisibility(false)`를 보내면 멈추고, 둘 다 보이면 이어 그린다. 숨김에서 돌아와도 애니메이션이 튀지 않게 그리기 사이 시간은 250ms로 자른다.
- **픽셀 예산**(`render3d/pixel-budget.ts`): 픽셀 비율 = `renderPixelRatio(사무실 CSS 폭, 높이, dpr)` — `min(dpr, 2)`에서 시작해 그리는 픽셀이 `MAX_RENDER_PIXELS = 960 × 576 × 4`(기본 사무실을 비율 2로 그린 면적, 약 2.2M px)를 넘지 않게 낮추되, 1 밑으로는 내리지 않는다(dpr이 1보다 작으면 dpr). 기본 창은 화질 그대로이고, 최대화는 기본 창만큼만 그려 OS가 늘린다 — DOM 글(말풍선·이름표·제목 띠)은 그대로 선명하다. 측정에서 GPU 사용이 그리는 픽셀에 비례했다([로드맵](../roadmap.md#5단계-측정2026-11-16)).
- **그림자는 굽는다**: `shadowMap.autoUpdate = false`, 다시 굽기(`needsUpdate`)는 처음·가구가 다 읽혔을 때·명판·카드·`+N팀` 판 보임이 바뀔 때·WebGL 컨텍스트 복구(`webglcontextrestored`) 때만 — 매 프레임 그림자 맵 갱신 없음. 캐릭터는 그림자를 드리우지 않고 발밑에 블롭(방사형 원판, `character-parts.ts`)을 깐다. 컨텍스트 복구 때는 판의 지난 면 값도 비워(`signs.invalidate()`) 텍스처를 다시 올린다.
- **에셋은 CSP 안에서 읽는다**(앱 CSP `default-src 'self'`): `render3d/asset-manifest.ts`의 모든 URL은 Vite `?url` import라 빌드에서 같은 출처 파일(`/assets/…`)로 나간다. `vite.config.ts`의 `assetsInlineLimit`가 `src/assets/office-3d/`만 인라인을 끈다 — 작은 GLB·PNG가 `data:` URL로 박히면 `GLTFLoader`의 `fetch`를 `connect-src`가 막는다. glTF 안의 박힌 이미지(`blob:`가 생김)·`data:`·`http(s)` URI·Draco·Meshopt·Basis 압축은 쓰지 않는다(`asset-files.test.ts`). glTF가 가리키는 텍스처(`colormap.png`)는 빌드에서 이름에 해시가 붙으므로 로더의 `setURLModifier`가 파일 이름을 `TEXTURE_URLS`의 URL로 바꿔 끼운다. 에셋 폴더 합계는 5 MB 이하(`ASSET_BUDGET_BYTES`).
- **에셋 실패에 죽지 않는다**: `loadOfficeAssets`는 reject하지 않는다 — 읽지 못한 파일만 빠지고 `console.error` 한 번. 방·명판은 에셋을 기다리지 않고 바로 그리고, 없는 가구는 건너뛰고, 없는 캐릭터 모델은 seed 색 캡슐로 그린다.
- **가구**(`office-props.ts` 배치 → `furniture.ts`): 두 번 이상 쓰는 모델은 하위 Mesh마다 `InstancedMesh` 하나, 한 번만 쓰는 모델은 재질별로 `mergeGeometries`. Kenney GLB 재질은 `KHR_materials_unlit`(빛을 안 받음)이라 같은 색·map의 `MeshStandardMaterial`로 바꿔 빛·그림자를 받게 한다. 8단계부터 Kenney 모델은 17개만 읽고(나머지 14개는 파일만 남음 — `asset-files.test.ts`의 `KEPT_UNUSED`), 책상·컴퓨터·팀장 의자·칸막이·소품은 코드 도형이다([90년대 사무실](#90년대-사무실8단계)). 책상 상태 불빛은 [CRT 뒷면](#90년대-사무실8단계)(`monitor-screens.ts`). 팀 색 구역 깔개(5~8단계 코드 도형 `zone-rugs.ts`)는 9단계에 지웠다 — 방 안 바닥은 카펫 하나다([팀 명판](#팀-명판9단계)).
- **앉는 방향**(6단계, `office-props.ts`): 앉은 사람은 카메라 쪽인 **동쪽**을 본다(`SEATED_FACING`) — 기본 카메라에서 얼굴이 3/4 정면으로 보인다. 책상은 자리 + 12(동쪽), 책상 위 컴퓨터(자리 + 12 `COMPUTER_OFFSET`)는 사람(서쪽)을 보고 놓인다. 상태색은 카메라에 보이는 면이다 — 6·7단계는 노트북 뚜껑 뒷면, 8단계부터 CRT 뒷면. 7단계 자리 배치에서 먼 열 책상 동쪽 끝(구역 원점 + 115.5)에서 세로 통로(x 210·350)까지 10.5px, 구역 1·3 리드 곁책상 서쪽 끝에서 세로 통로 x 210까지 9.3px — 캐릭터 몸 반폭 6px 이상(`office-props.test.ts`).
- **조명**(`room.ts`): 8단계부터 형광등 빛이다 — [90년대 사무실](#90년대-사무실8단계). 6단계 값(따뜻한 해 `#ffe0b8` 3 `[1, 3, 2]`·하늘빛 `#fff1dc`/`#4a3c34` 0.95·보조광 `#b9cdf5` 0.35)은 바꿨다.
- **캐릭터**: 보이는(`visible`) 프레임만 3D 캐릭터·애니메이션 믹서를 둔다(`character-pool.ts` — 숨은 팀이 많아도 보이는 수만큼). 외형은 `lookSeed(key)`(FNV-1a 해시) → `pickLook`으로 13명 중 하나 — 같은 key는 늘 같은 외형. 키는 1.5 월드(`CHARACTER_HEIGHT`). 앉으면 몸을 좌판 높이(책상 의자 `DESK_SEAT_HEIGHT`·소파 `SOFA_SEAT_HEIGHT`)로, 방향은 최단 각으로 보간한다. 복제한 골격(뼈 텍스처)은 `dispose`에서 놓는다. `prefers-reduced-motion`이면 클립을 흘리지 않는다. 역할 모자는 [아래](#90년대-사무실8단계) — key의 `roleIcon`이 바뀌면 풀이 그 view를 놓고 새로 만든다(8단계).
- **자세 → 클립 표**(`render3d/clip-table.ts`): 감독의 자세 이름을 Kenney Mini Characters 클립 후보 목록으로 바꾼다 — 앉아 타이핑 `drive`, 걷기 `walk`, 기다림 손 들기 `attack-melee-left`를 0.19초에 멈춘 자세(없으면 `holding-left`), 끝남 `emote-yes` 한 번(끝 자세에서 멈춤), 막힘 `emote-no` 반복, 책장·파쇄기·우편함 `interact-right`, 쉼·서기 `idle`. 앉은 자세는 하체를 앉은 대기(`sit`)에서 가져와 윗몸 클립과 합친다. 클립은 0.25초에 섞어 바꾼다. 표에 없거나 모델에 없는 클립이면 앉은 대기 → 대기 → 바인드 포즈 순으로 대체하고 던지지 않는다.
- **오버레이 기준점**(`lib/render/overlay-points.ts`): 말풍선·머리 위 아이콘은 머리 위 점(선 1.5·앉음·소파 높이가 다름), 이름표·역할 아이콘은 발 점을 `fit.project`로 투영해 **정수 CSS px**로 반올림한다 — 가만히 있는 캐릭터는 매 틱 같은 값이라 DOM 쓰기가 없다.
- **DOM 아이콘**: 머리 위 아이콘 6종(`head-icon-art.ts`)·역할 아이콘 8종(`role-icon-art.ts`)은 4단계 픽셀 그림을 옮긴 줄 배열이고, `overlay-icon.ts`가 SVG로 그린다(`createElementNS`·`setAttribute`만 — S5). 그림 1칸 = 2 CSS px(`ICON_CSS_PIXEL`, 창 크기와 무관하게 고정), 머리 위 아이콘이 튀는 높이(`iconLift`)도 칸 단위다(창 배율을 곱하면 큰 창에서 말풍선 꼬리와 겹쳤다). 역할 아이콘은 상태색을 쓰지 않는다. 8단계부터 보통·큰 창(`!fit.small`)의 역할 아이콘은 3 CSS px/칸(21px, `ROLE_ICON_BIG_CSS_PIXEL`) — SVG는 그대로 2px로 그리고 `.roleBig > svg`가 보이는 크기만 키운다. 아래끝이 이름표 최대 높이(18)에 맞게 `ROLE_ICON_BIG_OFFSET_PX`(18 − 21 = −3px)만큼 올려 `OVERLAY_REACH`는 그대로다. 작은 창은 14px 그대로(시제품에서 큰 아이콘이 480에서 붐볐다).
- 짧은 활동은 도착한 뒤 최소 **600ms**는 보여 준다(`MIN_POSE_MS`) — 빠른 도구가 깜빡이지 않게. 그 사이 온 새 상태는 마지막 하나만 기억했다가 시간이 차면 적용한다. 걷는 중에 온 새 상태는 기다리지 않고 바로 목적지를 바꾼다. `waiting`은 이 최소 표시 시간을 무시하고 즉시 적용한다(2단계 캐릭터 감독 규칙).
- 패널(말풍선 바깥 UI) 스타일은 **CSS Modules**(Vite 내장, 의존성 없음).
- 그리는 경로의 조회 함수(좌석·자세·아이콘·모델·클립 찾기 등)는 **모르는 key에 던지지 않는다** — 모르면 그리지 않거나(`hidden`/건너뛰기) 대체로 그릴 뿐이어야 한다. 에러 경계가 사무실 전체를 내리면 반목표 1(기다림이 안 보임)을 키운다. 장면은 한 프레임이 던지면 그 프레임만 건너뛰고 콘솔에 고정 문구를 한 번만 남긴다(글이 섞일 수 있는 오류 내용은 남기지 않음).
- 화면을 처음 열었을 때 모두가 문에서 줄지어 들어오지 않게, **서버의 첫 스냅샷을 받기 전에는** 캐릭터 상태 기계(감독)에 에이전트 목록을 넘기지 않는다 — WebSocket `onopen` 때의 빈 배열과 실제 `snapshot`의 배열은 참조가 다르므로 그 차이로 구분한다.
- **모니터 계약**(화면은 8단계부터 CRT 뒷면 불빛 — 6·7단계는 노트북 뚜껑 뒷면, 코드 이름은 그대로 `monitor`): 캐릭터가 자기 책상이 있으면(앉아 있든, 다른 자리에 가 있든) 그 모니터는 지금 보여 줄 모습의 화면 값이고, 책상이 없으면 `null`이다. 빈 책상(아무도 안 앉음)의 모니터는 렌더러가 `off`로 그린다.

## 90년대 사무실(8단계)

[설계](../superpowers/specs/2026-11-18-stage-8-retro-office-design.md) — 1990년대 닷컴·대기업 초창기 사무실. 새 3D 모델 파일은 없다(모두 코드 도형). 색은 팀·상태에만 쓴다는 규칙은 그대로다 — 가구·모자는 무채색·베이지·나무 톤이다.

- **방 안 바닥**(`room-floor.ts`): 그레이지 카펫 `#9b9388`. 무늬는 캔버스(512px, 카펫 타일 4×4장·한 장 2월드, 타일마다 결을 90° 돌리는 쿼터 턴, 밝기 흔들림·점 무늬·옅은 이음매)를 `CanvasTexture`로 바로 올린다 — 이미지 파일·URL 없음, 캔버스가 없으면(Node·테스트) 바탕색만.
- **건물 바닥**: 방 밖은 같은 층의 더 어둡고 채도 낮은 카펫 `#5d5b56` 판 하나(200×200 월드, y −0.01)가 창 끝까지 잇는다 — 앱 창 크기·3840×600까지 카메라 절두체 모서리를 덮는다(`room.test.ts`). 빛을 안 받는 `MeshBasicMaterial`(`toneMapped: false`)에 보이는 색을 그대로 구웠다(빛 받는 재질은 headless +24%쯤). 이웃 사무실 소품은 두지 않는다(방 밖이 시선을 끌지 않게).
- **벽**(`room-walls.ts`): 두께 0.22(`ROOM.wallThickness`) 상자를 바닥 가장자리 바깥에 세운다. 북·서는 벽 높이, 남·동은 0.32로 낮게 잘린 단면(`CUT_WALL_HEIGHT` — 시선을 막지 않게). 북쪽 벽은 문 자리(문 조각 가운데 ±0.48, 위 끝 1.84 — 위에 상인방 하나)를 비운다. 몸 `#c6c2b4`·단면 윗면 띠 `#4a4640`은 각각 병합 Mesh 하나(그리기 호출 2). three를 모르는 상자 값(`wallShellBoxes`)을 테스트가 본다.
- **비네트**(`office-view.module.css` `.stage::before`): 가상 요소 한 층 — `radial-gradient(ellipse at 50% 50%, transparent 55%, rgb(20 19 17 / 0.5) 100%)`, 전체를 덮고 `pointer-events: none`, z-index 없음(캔버스 위, 오버레이 1·기록 창 2 아래). 3D 장면에는 투명 판을 두지 않는다(시제품 성능 원인 후보).
- **빛**(`room.ts`, 형광등): 하늘빛 `HemisphereLight("#eef2f4", "#7b7a76", 1.35)`, 주광 `#f4f7fa` 1.7 방향 `[1, 6, 2]`(거의 위 — 조금 기울여 6단계 면 순서 윗면 > 남쪽 면 > 동쪽 면을 남김, 그림자는 주광만, 진하기 0.55·반경 6), 보조광 `#e8eef8` 0.45 `[-6, 5, 8]`. 그림자 굽기·톤 매핑 노출은 그대로.
- **다시 칠하기**(`furniture-palette.ts`, three를 모름): 남긴 Kenney 모델의 재질 색을 팔레트로 바꾼다 — 재질 이름별(`wood` 라미네이트 `#b39b78`, 금속 셋, 회의실·휴게·문 앞 깔개 `carpet` `#7d7468`, Kenney 흰 벽 안쪽 면 `_defaultMat` → 벽 단면과 같은 `#c6c2b4`)과 모델별(책상 의자 진회색 `#4b4b4e`, 회의 의자 `#55555a`, 소파 갈색, 골판지 상자 `#b98b5a`). 모델별 표가 먼저, 둘 다 없으면 원래 색(유리·식물 등).
- **코드 도형 가구**(`retro-desks.ts`·`retro-chair.ts`·`retro-props.ts` 조각 목록 → `retro-build.ts`): 조각은 상자·원기둥(`BoxPart`), 도형마다 같은 색 조각끼리 합친 geometry 하나 + `InstancedMesh` 하나라 그리기 호출은 도형·색 수이고 책상·칸막이 수와 무관하다(`retro-build.test.ts`). 에셋을 기다리지 않고 마운트 때 그린다. 배치는 `office-props.ts`의 `retro(…)`(모델 이름 `RetroModel`, `prop-place.ts`), 발자국은 Kenney 가구와 같이 막기·겹침·통로 검사를 받는다.
  - **문짝 책상**(`door-desk`): 발자국은 Kenney 책상과 같다(1.762 × 0.941 — 자리·길 계산 그대로). 문짝 상판(틀 `#d8b98a`) 위로 패널 두 칸이 0.05 돌출(윗면 = `DESK_TOP_HEIGHT`, 가운데 밝은 판·둘레 홈), 4×4 각목 다리 4(`#a8895e`), 뒤 모서리 경첩 3과 경첩 쪽 띠, 손잡이 구멍 1. 리드 ㄱ자 책상도 문짝 책상 둘이다.
  - **컴퓨터**(`computer`, 책상 가운데에서 사람(서쪽)을 봄): 베이지 CRT(아이보리 `#d8d2c2`, 베젤·유리·몸통·뒤 몸통)를 문짝 넓은 아래 틀(북쪽 끝) 위에 — 가운데 두면 카메라에서 북쪽 패널을 덮었다. 키보드는 사람 앞, 본체는 책상 밑 바닥.
  - **상태 불빛 = CRT 뒷면**(`monitor-screens.ts`): 뒤 몸통 뒷면 바로 뒤 0.40 × 0.34 평면(`STATUS_LIGHT`) — 월드 법선이 동쪽(카메라 쪽). 24개가 `InstancedMesh` 하나(그리기 호출 1)이고 상태색은 인스턴스 색(빛·톤 매핑 안 받는 흰 재질). 바뀐 책상 색만 쓰고 바뀐 게 없으면 색 버퍼를 다시 올리지 않는다. 6단계 모니터 계약(`MonitorScreen` → `MONITOR_COLORS`)은 그대로.
  - **팀장 의자**(`lead-chair`, 리드 자리): 좌판 윗면 = `DESK_SEAT_HEIGHT`, 팔걸이 2, 높은 등받이 + 머리 받침(위끝이 앉은 머리 바로 아래), 십자 받침. 빈 의자도 좌판·팔걸이로 의자로 읽힌다. 멤버는 Kenney 책상 의자.
  - **칸막이**(`partition-layout.ts`, three를 모름): 구역의 **북·서 둘레**(카메라 반대쪽)와 **앞(남쪽, 카메라 쪽) 한 조각**(9단계 `FRONT_PARTITIONS`)에 선다. 높이 1.06(받침 + 패브릭 `#c9bfa8` + 윗단 띠). 윗단 띠는 흰 재질 + 인스턴스 색 = 그 구역 `TEAM_COLORS[zone].accent`. 동쪽은 세로 통로라 두지 않는다. 틈(출입구)은 길 그래프에서 계산한다 — 둘레를 지나는 간선마다 ±8px(몸 반폭 6 + 2), 북쪽은 멤버 열 뒤 걷는 줄, 서쪽은 리드 자리 줄. 북쪽 둘레는 먼 열 걷는 줄 앞에서 끝난다(먼 열 위 책상이 위 복도에서 6.9px뿐). 북·서는 구역마다 4조각, 틈 8개.
    - **앞 칸막이**: 명판 자리 `ZONE_SIGNS`(구역 원점 + (55.5, 76) — 옛 바닥 팻말 발자국 가운데 그대로, 먼 열 아래 책상 바로 남쪽)에 길이 96, 받침 두께 2.8(옛 팻말 3보다 얇음), 틈 없음. 같은 `PARTITION` 템플릿이라 윗단도 팀 색이고 기존 칸막이 `InstancedMesh`에 인스턴스로 들어가 그리기 호출이 늘지 않는다. `PARTITION_SEGMENTS`에 들어가 `PROPS`의 막기·겹침·세로 통로 여유·문에서 닿기 검사를 다른 가구와 똑같이 받는다(따로 두던 팻말 발자국 `SIGN_FOOTPRINTS`는 지웠다). 높이 1.06은 옛 팻말 위끝 1.17보다 낮다. 앞면에 [팀 명판](#팀-명판9단계)이 붙는다.
  - **소품**: 파일 캐비닛 둘(`#6e7a80`, 자료실 — 열린 책장 대신), 바퀴 달린 화이트보드 하나(회의 테이블 서쪽 — 회의실 벽 화이트보드는 뺌, `wall-boards.ts`), 냉온수기 하나(휴게 옆, 몸통 아이보리·물통 `#4a6b8a`), 골판지 상자 다섯(Kenney, 다시 칠함). 판서·손잡이는 무채색. 노트북·Kenney 책상·열린 책장은 없다(`retro-layout.test.ts`).
- **역할 모자**(`role-hats.ts`·`role-hat-shapes.ts`): 역할 아이콘 키(`CharacterFrame.roleIcon`)마다 모자 하나 — 개발자 `hammer` 헤드폰, 보안 담당 `shield` 경비 모자, 조사원 `compass` 탐험 모자, 설계자 `set-square` 흰 안전모, 문서 담당 `book` 베레모, 리뷰어 `glasses` **손 돋보기**(오른팔 뼈), 팀장 `crown`·표 밖/서브 `ring`은 없음. 리뷰어 단서는 검정 채움 실루엣 비교로 골랐다 — 안경은 머리 실루엣 안에 묻히고 빨간 펜은 상태 빨강과 겹친다.
  - 모자 색은 무채색·재질 톤(CIELAB 채도 C* ≤ 30, 팀 색·상태색에서 ΔE76 ≥ 12 — `role-hats.test.ts`. 8단계까지는 깔개 색도 봤다), 모양마다 정점 색 geometry 하나(`mergeGeometries`), 재질은 모두 하나(`vertexColors`).
  - **뼈 붙이기**: 캐릭터 뼈(`head`, 돋보기는 `arm-right`)에는 빈 기준점(`Object3D`)만 붙인다 — 자리는 바인드 포즈 머리 상자 윗면 가운데, 배율은 머리 폭. 그림은 모자 모양마다 `InstancedMesh` 하나(용량 8에서 두 배씩)가 그리기 전 `sync()`로 기준점 월드 행렬을 옮겨 그린다 — 그리기 호출은 사람 수와 무관하게 최대 6. 뼈가 없는 모델(캡슐)은 모자 없이 던지지 않는다. view를 놓으면 기준점이 떨어지고 인스턴스에서 빠진다.
  - **역할이 바뀌면**(`character-pool.ts`): key마다 view를 만들 때의 `roleIcon`을 기억하고, 프레임 값이 달라지면 view를 놓고 새로 만든다 — 애니메이션 중인 골격에서 머리 상자를 다시 재면 자리가 틀어져서다. 그 순간 클립이 처음부터 다시 돈다(`agentType`이 늦게 올 때 에이전트마다 많아야 한 번).

## 팀 명판(9단계)

[설계](../superpowers/specs/2026-11-18-stage-9-team-nameplates-design.md) — 바닥 팀 색 깔개와 바닥 팻말을 빼고, 팀 이름을 구역 앞 칸막이에 붙은 90년대 검정 각인 플라스틱 명판으로 보인다. 근거 요지: 90년대 사무실은 카펫이 균일했고(부서마다 카펫 색을 나누는 것은 2010년대 이후 흐름), 팀 표시는 칸막이에 붙이는 각인 명판(짙은 바탕 + 흰 글자)이 가장 흔했다. 새 에셋 없음 — 코드 도형 + 캔버스 글.

- **글은 3D 판 앞면 텍스처**(5단계부터, 그리기 `sign-face.ts` · 판 하나 `sign-plate.ts` · 배치 `sign-boards.ts`): 2D 캔버스에 `fillText`로 그린 `CanvasTexture`(URL을 만들지 않음, 이방성 필터 최대 8). 판에 그린 글은 깊이로 가려지고 DOM 말풍선·아이콘(늘 캔버스 위)을 덮지 않는다(4단계는 DOM 팻말 글이 아래 구역 기다림 말풍선을 덮었다). 반대로 DOM 이름표·아이콘은 명판 글을 덮을 수 있다. 판 하나 = 몸 상자(두께 0.03, `<name>-shell`) + 앞면 글 평면(`<name>-face`)이고, 명판·카드·`+N팀` 판이 같은 `makeBoard`를 쓴다.
- **명판**(`zone-sign-<z>`): 앞 칸막이 패널 앞면, 위끝 0.94(칸막이 윗단 띠 0.98 바로 아래). 크기 `SIGN_SIZE` 84 × 12.5 논리 px(세로는 높이 — 월드 5.25 × 0.78). 실물보다 크게 잡았고 판정은 960×608 앱 1배에서 대문자 높이 ≥ 7 CSS px다(지금 약 8.3). 몸 검정 `#161616`, 글·겹테 흰 `#f4f2ec`(`PLATE_COLORS` — 각인판의 윗층 색 `base`, 깎아 드러난 속심 색 `core`). 검정은 네 팀 색 모두와 갈린다(시제품의 남색은 구역 2 `#332288`과 겹쳤다). 명판 밑에 팀 색 띠(`nameplate-strip`, 높이 0.06).
  - 글: IBM Plex Sans KR 600, 글자 크기 = 캔버스 높이 × 0.64(`NAME_FONT_SCALE` — 캔버스 1024×152에서 97px). 대문자 키(`CAP_HEIGHT` 0.698 em)가 판 세로 가운데에 오게 바닥선을 둔다. 겹테는 가장자리 안쪽 가는 선 넷.
  - **대문자**: `plateText`가 라틴 글자(`\p{Script=Latin}`)만 대문자로 바꾼다 — 한글·숫자·그리스 문자 등은 그대로(`demo-pricing` → `DEMO-PRICING`, `결제-v2` → `결제-V2`). 원래 표기는 기록 창 머리·이름표 `aria-label`에 그대로다.
  - 글 칸은 판 폭 − 좌우 패딩(캔버스 높이 × 0.22씩)이고 넘치면 **가운데 줄임**(`middleEllipsis` — 예 `AGENT-O…-BRANCH`). 카드가 보이는 동안은 왼쪽 카드 폭 + 틈 0.1월드(`TAB_RESERVE`)를 비우고 남은 칸 가운데에 그린다 — 그때만 긴 이름이 더 줄 수 있다(8단계 칩과 같은 동작).
- **`+N`·`!+N` 카드**(`zone-tab-<z>`): 숨은 멤버가 있을 때만, 명판 **왼쪽 끝 앞**(명판보다 0.005 앞, 명판 세로 가운데)에 꽂힌 18 논리 px × 0.56 월드 판. 숨은 쪽에 기다림이 없으면 흰 판 `+N`, 있으면 노란 판 `!+N`(`#ffd23f`·검정 글 — 색에만 기대지 않게 `!` 글자도). 카드 몸은 `#d9d4c6`. 왼쪽 끝인 이유: 카드는 멤버 다섯 자리가 다 찼을 때만 보여 그 구역 자리 이름표가 늘 함께 있다 — 칸막이 윗단 위(설계의 오른쪽 위)는 이름표에 덮이고, 명판 오른쪽 끝은 뒤 구역(Z0·Z1)에서 앞 구역 먼 열 위 자리 CRT에 가린다(직교 카메라라 창 크기와 무관). 카드 텍스처 폭은 명판과 같은 px/월드 밀도인 219px다(`TAB_TEXTURE_WIDTH` → `plateCanvasSize`의 `textureWidth`, 생략하면 1024).
- **`+N팀` 판**(`team-plaque`): 북쪽 벽, 문 조각 바로 왼쪽(자리 (301, 10), 28×14 논리 px, 가운데 높이 1.5 `TEAM_PLAQUE_HEIGHT`). 같은 검정 각인 판에 흰 `+N팀`, 숨은 팀에 기다림이 있으면 노란 판 `!+N팀`.
- **보임**: 빈 구역 명판(카드 포함)·숨은 멤버 0의 카드·숨은 팀 0의 `+N팀` 판은 **판째 숨긴다**. 보임이 바뀌면 `update`가 true를 돌려 정적 그림자를 한 번 다시 굽는다. 3D 판이라 작은 창에서도 보이지만 480×320에서는 명판 글이 읽히지 않는다(팀 구분은 칸막이 띠).
- **면 값이 바뀔 때만 다시 그린다**: 지난 면 값과 필드 비교 — 명판 `NameFace{name, reserve}`(`sameNameFace`), 카드·`+N팀` 판 `CountFace{count, waiting}`(`sameCountFace`). 매 틱 문자열 키를 만들지 않는다. 카드가 생기고 없어질 때만 명판도 다시 그린다(`reserve`). WebGL 컨텍스트 복구 때는 `invalidate()`가 지난 면 값을 비워 다음 `update`가 보이는 면을 다시 올린다.
- **글꼴 로드 뒤에 그린다**(8단계 규칙 그대로 — [글꼴](#글꼴8단계)): 글꼴 준비 전에 들어온 board는 마지막 것만 쌓아 두고, 준비되면(로드가 거부돼도) 그린다.

## 팀 구역과 역할(4단계)

- 사무실 논리 크기 **480×288**(타일 16×16). 팀 구역 4개(2×2) × 6자리(머리 1 + 멤버 5) = 24자리(`office-layout.ts`). 걷기 속도 **초당 4.5타일**(`WALK_TILES_PER_SEC`, `character-machine.ts`) — 넓어진 사무실에서 구역 들르기(도착 뒤 600ms 표시)가 다음 상태 전에 끝나게 한 값.
- 캐릭터는 **프로젝트**(서버가 보내는 `folder` — 저장소 이름, worktree·하위 폴더도 같이 묶는다, [백엔드 규칙](../backend/conventions.md)) 단위로 구역에 앉는다(`team-key.ts`). 같은 세션의 서브는 그 세션 메인의 팀을 따라간다 — 메인이 아직 안 보이면 자기 `folder`로 임시 배정했다가, 메인이 처음 보이는 순간 **한 번만** 그 팀으로 옮기고, 그 뒤 메인이 사라져도 유지한다.
- 구역 안 자리(`zone-seating.ts`): 자리 0(머리)은 가장 먼저 온 리드만 앉는다(없으면 비움). 나머지(1~5)는 먼저 온 멤버부터. 자리가 모자라면 기다림은 화면에서 사라지지 않는다 — 숨은 기다림만 보이는 멤버 중 가장 오래 조용한 사람과 자리를 바꾼다(**히스테리시스** — 바꾸는 계기는 숨은 쪽의 기다림뿐이라, 같은 목록이 순서만 바뀌어 와도 자리는 그대로).
- **구역 자리 배치**(7단계, `office-layout.ts`·`office-paths.ts`·`render3d/office-props.ts` — 사용자 요청으로 다시 함): 구역마다 **쐐기형 섬**이다. 리드(머리 자리, 순서 0)가 서쪽 끝 세로 가운데에 앉고, 그 앞(동쪽)에 멤버 열 둘(가까운 열 2자리, 먼 열 3자리)이 리드 1 → 2 → 3으로 넓어진다. 모두 동쪽(카메라)을 봐서 리드 얼굴도 보인다. 자리(구역 원점 기준 `ZONE_SEATS`, 순서 = 자리 번호): 리드 (4, 31), 가까운 열 (50, 17)·(50, 45), 먼 열 (96, 31)·(96, 3)·(96, 59). 먼저 온 멤버가 리드 가까이 앉는다(가까운 열 → 먼 열 가운데·위·아래).
  - 한 열 안은 책상을 옆으로 붙인 **벤치**이고 간격 28(`BENCH` — 책상 세로 28.2라 0.2 겹쳐 붙음)이다. 열 간격 46은 앞 열 책상과 뒤 열 의자 사이에 걷는 줄을 넣는 값이고, 리드 줄 원점 + 31(`LEAD_ROW`)은 먼 열 위 책상이 북쪽 복도(y 66·170)에서 6.9 떨어지는 값이다. 자리는 **정수**여야 한다 — 감독 프레임이 위치를 정수로 반올림해 내보내 소수 자리면 앉지 못한다.
  - **리드 책상**은 본 책상에 곁책상 하나를 ㄱ자로 붙인 팀장석이다(`deskSet` — 본 책상과 같은 모델(8단계부터 문짝 책상 `door-desk`, 7단계까지 Kenney `desk`), 곁책상은 리드 자리 + (5.4, −21.7)에 앞면 남쪽, `LEAD_SIDE_DESK`). 리드 북쪽(카메라 반대쪽)이라 얼굴·상태 불빛을 가리지 않는다. 새 에셋 없음. 8단계부터 의자는 팀장 의자, 이름표는 `팀장`(왕관 그대로).
  - **길**: 가로 복도는 위 y 66과 구역 사이 y 170 두 줄이다(구역 안을 가로지르던 복도는 없앰). 리드는 서쪽 세로 통로(구역 0·2는 x 64, 1·3은 x 210)에서 가로로 들어간다. 멤버는 열 뒤(서쪽) 걷는 줄(자리 x − 14, `BEHIND_SEAT`)이 북쪽 복도에서 그 열 자리 줄까지 내려오고 자리마다 가로 한 칸이다. 남쪽은 앞 칸막이(9단계 — 그 전에는 팻말)가 있어 잇지 않는다. 자리는 모두 막다른 끝(간선 1개)이라 걷는 사람이 남의 의자를 지나지 않는다. 파쇄기 줄 y 122는 서쪽 통로 x 64에만 붙는다.
  - 자리 수(24)·`DESKS`·`Desk.head`·배정 규칙(`zone-seating.ts`·`team-seating.ts`)·숨은 멤버 `+N`·히스테리시스는 그대로이고, 바뀐 것은 좌표·가구·길뿐이다.
- 구역 배정(`team-seating.ts`): 프로젝트가 구역 수(4)보다 많으면 뒤에 온 팀은 통째로 숨는다. 숨은 팀 중 기다림이 있는 팀만 가장 조용한 보이는 팀과 통째로 바뀐다 — 그 밖은 바뀌지 않는다. 밀려난 팀은 모든 캐릭터가 그 틱에 안 보이고(걷던 중·구역 칸·쉼 칸 모두), 다시 보이면 문에서 걸어 들어온다(`hideAtDoor`, `character-machine.ts`).
- **이름표는 역할**이다(`role.ts`) — 아이콘 + **직함**(8단계 — 7단계까지는 하는 일 낱말), 왼쪽 정렬, 최대 폭 `40 × logicalScale` CSS px(`LABEL_MAX_LOGICAL` — 8단계에 28에서 넓혀 `보안 담당`이 줄임 없이 들어감), 글자 **11px**(줄 높이 14). 메인은 왕관·`팀장`. 서브는 `agentType`의 마지막 `:` 뒤를 소문자로 표에서 찾는다(`general-purpose`→망치·`개발자`, `reviewer`/`code-reviewer`→안경·`리뷰어`, `security`→방패·`보안 담당`, `explore`→나침반·`조사원`, `plan`→삼각자·`설계자`, `docs-writer`→책·`문서 담당`) — 못 찾으면 반지 아이콘 + 원래 이름(그마저 없으면 "서브"). 아이콘 키는 그대로이고 역할 모자도 같은 키를 쓴다([90년대 사무실](#90년대-사무실8단계)). **작은 창은 아이콘만**, 이름 글자는 숨긴다. 7단계부터 **역할 표 밖 이름**은 칸이 44 논리 px다 — 감독이 `labelFallback`에 앞 6글자 묶음 + `…`(`roleLabelFallback`)을 넣어 리드 브랜치 꼬리와 같은 칸·같은 대체 규칙(줄인 뒤 6글자 묶음 미만이면 대체 글)을 탄다. 역할 표 안 이름·메인·`agentType` 없음은 보통 칸(40) 그대로.
- **이름표 버튼**(6단계, `overlay-tag.ts`·`overlay-label.ts`): 이름표는 `button`(`type="button"`, 기본 모양을 지워 글 상자 그대로)이라 누를 수 있고 Tab으로 간다. 접근 이름은 `aria-label` = `<이름표 글> · <folder>`. 바로 왼쪽 역할 아이콘도 누를 수 있지만(`pointer-events: auto`) 버튼은 아니라 Tab 대상이 아니다. 둘 다 `data-agent-key`(원래 key)를 달아 누르기 판정이 찾는다. 말풍선·머리 위 아이콘은 그대로 `pointer-events: none`. 기록 창이 열린 에이전트의 이름표에는 `.selected`(`box-shadow: 0 0 0 2px` — outline이 아니라 키보드 `:focus-visible` 고리와 같이 보인다). 장면이 다시 만들어지면(store·mode 변경 — 선택은 그대로라 선택 동기화 effect가 다시 안 돎) 마운트가 끝날 때 `selectedKeyRef`(`use-history-panel.tsx`)로 선택 테두리를 다시 맞춘다(7단계). `aria-label`은 값이 바뀔 때만 `setAttribute`한다(`overlay-tag.ts` `write`의 값 비교).
- **이름표 줄임**(5단계, `overlay-label-fit.ts`): 모든 이름표 글은 실제 글 칸 폭(칸 폭 − 왼쪽 띠 3 − 오른쪽 테두리 − 좌우 패딩 4·4)에 맞춰 **가운데를 줄인다**(`middleEllipsis` — 앞 ⌈n/2⌉·뒤 ⌊n/2⌋ 글자 묶음 + `…`. 6단계부터 `Intl.Segmenter` grapheme 단위라 ZWJ 이모지 묶음을 가르지 않는다). 상태마다 굵기(기다림만 굵게)와 오른쪽 테두리(상태 규칙 2px, 그 밖 1px)가 달라 상태를 함께 넣어 재고, 글·칸 폭·굵기·여백이 같으면 다시 안 잰다(key별 캐시). 7단계부터 맞춤 결과(`LabelFitResult`)는 글과 함께 대체 글로 떨어졌는지(`fellBack`)·같은 칸에 맞춘 대체 글(`fallbackText`)·이름표 상자 폭(`width`·`fallbackWidth`)을 캐시에 같이 둔다 — 구역 두 번째 단계와 말풍선 장애물이 재측정 없이 읽는다. 대체 글이 `…`로 끝나면(역할 표 밖 이름) 가운데 줄임 대신 들어가는 만큼 앞 글자 + `…`로 줄이고(`fitFallback` — 넓은 글자에서 `…`가 둘 생기지 않게), `팀장 N`은 가운데 줄임 그대로다. 글꼴 로드가 끝나면 맞춤 캐시를 새로 만든다([글꼴](#글꼴8단계)). CSS 끝 말줄임(`.oneLine`)은 안전망으로 남는다.
- **같은 구역 리드 둘**(5단계, `lead-label.ts`): 같은 구역에 보이는 리드가 둘 이상이면 리드 이름표 글을 **브랜치 꼬리**(`AgentView.branch`의 마지막 `/` 뒤 — 줄이지 않고 넘기고 칸에 맞춘 줄임은 오버레이가 한다)로 바꾼다. 꼬리가 없거나 겹치면 `팀장 1`·`팀장 2`(온 순서 — 7단계까지 `리드 N`). 왕관이 이미 팀장이라고 말하므로 꼬리 글에 직함을 붙이지 않는다. 6단계부터: 브랜치 꼬리를 단 리드 이름표만 칸이 **44 논리 px**(`LEAD_BRANCH_LABEL_MAX_LOGICAL`, 보통 40 — 7단계까지 28)이고, 칸에 맞춰 줄인 뒤 원문이 **6글자 묶음 미만**만 남으면 꼬리 대신 `팀장 N`(`labelFallback`)을 쓴다. 묶음은 책상 자리가 아니라 **팀 구역**으로 정해 책상 자리가 없는 리드(`deskId`가 null)도 들어가고, 걸어 나가는 리드는 퇴장 시작 때(팀 배정이 그 key를 지우기 전) 적어 둔 구역을 퇴장이 끝날 때까지 쓴다(`leaving-zone.ts`). 바뀌지 않는 프레임은 같은 객체를 그대로 돌려줘 DOM 쓰기가 생기지 않는다. 7단계부터 **구역 단위로 한 방식**이다: 이름표를 쓰기 전 구역 두 번째 단계(`markZoneFallbacks`, `overlay-label.ts`)가 브랜치 꼬리를 단 리드들의 맞춤 결과(`fellBack`)를 구역마다 모아, 하나라도 `팀장 N`으로 떨어진 구역은 그 리드들 모두 미리 잰 `fallbackText`로 쓴다. 구역은 `CharacterFrame.zone`(감독의 `zoneOf` — 책상이 없어도, 걸어 나가는 중이어도 팀 구역)으로 정한다. 키별 캐시만 읽어 재측정이 없고, 구역 표는 구역 수 길이 배열을 틱마다 다시 채운다(새 배열 없음). 강제된 이름표도 값이 바뀔 때만 쓴다. 역할 표 밖 서브의 대체 글은 이 묶음과 상관없다.
- **팀 색**(5단계, `team-colors.ts`): 구역마다 강조색 하나(팀 색 = 장소 색 — 보이는 구역이 늘 4개라 4색이 겹치지 않는다). Paul Tol 정성 팔레트 후보 17색의 모든 4색 조합을 정상·적록(제1·2)·청황 색약 시뮬레이션(Machado 2009)에서 CIELAB 거리로 비교해, 4색끼리와 상태색(노랑·빨강·초록)과의 최소 거리가 가장 큰 조합(최소 ΔE 25.3)을 골랐다 — 구역 0~3 `#33bbee`·`#aa4499`·`#332288`·`#bbbbbb`. 쓰는 곳(9단계부터): 칸막이 윗단 띠(8단계, 앞 칸막이 포함), 명판 밑 띠(`nameplate-strip`), 이름표 왼쪽 3px 띠(`.team0`~`.team3` — `overlay-css.test.ts`가 CSS와 `TEAM_COLORS`를 묶는다). 8단계까지 쓰던 구역 깔개(강조색 65% + 크림 35%)·팻말 판 테두리는 없다 — 90년대 사무실은 카펫이 균일했다(9단계 조사). `TEAM_COLORS`는 `accent` 하나뿐이다(깔개 색 `rug` 필드는 지움). 상태 테두리는 이름표에서 위·오른쪽·아래만 그려 팀 띠를 덮지 않는다. 회의실·문·휴게 깔개는 팀 색이 아니다(8단계부터 그레이지로 다시 칠함 — 7단계까지 분홍). 역할은 색을 쓰지 않는다 — 색은 팀(장소)과 상태 둘에만.
- **10분 쉬기**(`rest.ts`): 메인이 `done`·`idle`로 **벽시계** 기준 10분(`REST_AFTER_MS` = 600000ms) 조용하면 소파·카운터 칸(4개, `REST_SLOTS`)에서 쉰다. `updatedAt`이 벽시계보다 미래(시계 조정)면 쉬지 않는다. 새 이벤트가 오거나 기다림이 되면 바로 자기 자리로 돌아간다. 쉬던 팀이 밀려나면 칸이 풀려 다른 리드가 쓸 수 있다.
- **팀 명판·넘침 표시**: [팀 명판(9단계)](#팀-명판9단계). 5~8단계 바닥 팻말(96×10 판·강조색 테두리·오른쪽 끝 칩 `+N`)은 9단계에 앞 칸막이 명판·`+N` 카드로 바뀌었다.

## 말풍선

- **DOM 오버레이**(캐릭터 좌표에 맞춘 요소)에 **`textContent`만** 적는다. `innerHTML`·`dangerouslySetInnerHTML` 금지([보안 S5](../security/local-data.md#s5-화면에-그리기)). 말풍선·이름표 글은 3D 캔버스에 그리지 않는다 — DOM 규칙 하나로 S5를 지키고, DOM 글은 픽셀 예산과 상관없이 선명하다. **예외는 팀 명판·`+N` 카드·`+N팀` 판 글**(3D 판 텍스처, [팀 명판](#팀-명판9단계) — [ADR 004](../adr/004-stage-5-three-renderer.md)).
- 글꼴은 `OVERLAY_FONT_FAMILY`(`overlay-font.ts`) — 8단계부터 IBM Plex Sans KR이 맨 앞이다([글꼴](#글꼴8단계)). 말풍선 폭 재기(`text-measure.ts`)·명판 텍스처도 같은 글꼴 문자열을 쓴다.
- 비밀값 가리기는 서버가 한다. 화면은 받은 글을 그대로(길이만 줄여) 그린다.
- 글이 빈 문자열이면 숨긴다. 단, 놓치면 안 되는 상태는 기본 문구를 보인다(`waiting` → "기다리는 중", `failed` → "막혔어요") — 고정 문자열이라 S5를 어기지 않는다. 이 규칙은 `visibleBubbleText`(`overlay-bubble.ts`) 하나이고 기록 모으기도 같은 함수를 쓴다. 6단계부터 서버가 생각 중(`think`)에 빈 글을 보내 생각 구름 아이콘만 보인다.
- **퇴장 중**(6단계, 문으로 걸어 나가는 동안 — `CharacterFrame.leaving`)에는 상태와 상관없이 말풍선을 숨기고 이름표만 보인다(끝난 일의 말이 문까지 따라가지 않게).
- **막힘 문구**(5단계, `failure-text.ts`): 서버가 `StopFailure`에서 만드는 `막힘: <error>`가 정확히 그 꼴이고 `<error>`가 Claude Code hook 문서의 알려진 오류 종류 12가지 중 하나면 `막혔어요 · <사람 말>`로 바꿔 보인다(예 `막힘: rate_limit` → `막혔어요 · 사용량 한도`). 표 찾기는 `Object.hasOwn`(`constructor`·`__proto__` 같은 키는 모르는 모양으로). 모르는 모양은 받은 글 그대로(서버 문구가 바뀌어도 날 글로 돌아갈 뿐). server·계약은 그대로다.
- 가장자리(사무실 왼쪽·오른쪽 끝)의 캐릭터는 폭을 재지 않고 정렬 기준만 캐릭터 쪽 끝으로 바꾼다(`overlay-anchor.ts`) — 매 틱 레이아웃을 읽지 않으면서 사무실 밖으로 넘치지 않고 주인 근처에 머문다. 꼬리도 같은 쪽.
- **겹침 순서**(`z-index`, `overlay-bubble.ts`): 기다림 1000 > 막힘 999(`FAILED_Z`, 5단계) > 그 밖은 발 `x + y`(0~768 — 카메라에 가까울수록 위). 기다림은 사용자가 답해야 에이전트가 움직이는 신호라 맨 위, 막힘은 그다음이지만 일하는 중 말풍선 밑에 깔리지 않게. 같은 캐릭터의 이름표·아이콘도 같은 값.
- **작은 창**(`fit.small`, 5단계부터 방 배율 기준): 방 배율(`pxPerUnit`)이 `SMALL_PX_PER_UNIT` — 사무실 폭 720에서 방이 폭에 맞을 때의 배율(약 19.9 px/월드) — 보다 작으면 작은 창이다(`isSmallOffice(cssWidth, cssHeight)`, 폭·높이 둘 다 봄). 그래서 1920×388처럼 넓고 낮은 창도 작은 창이고, 기본 창(960×576)은 아니다. 작은 창은 말풍선 최대 폭을 `min(192, 사무실 CSS 폭 × 0.3)`으로 줄이고, `waiting`·`failed` 말풍선만 보이고 그 밖(`working` 등)은 숨긴다, 이름표 글자도 숨긴다(역할 아이콘은 보임). desktop 기본 창이 이 판정에 안 걸리는지는 이음새 테스트(`window-scale-seam.test.ts`)가 본다.
- 기다림 말풍선은 **노랑**(진갈 테두리·굵은 글자). **막힘 말풍선은 빨간 칠**(`#c2413a` 바탕·크림 글 `#fbf6ea`, 대비 4.74:1·굵게·진갈 2px 테두리, 꼬리도 빨강 — 5단계) — 끝남(크림 바탕 + 초록 테두리)과 밝기로 갈려 적록 색약에서도 구분된다. 이름표의 막힘은 테두리만. 끝남은 초록 테두리(`overlay.module.css`). 굵게는 기다림·막힘만. 머리 위 아이콘·책상 상태 불빛(CRT 뒷면)도 같은 상태색. 말풍선 모양은 알약(모서리 11px = 한 줄 높이 22의 절반).
- **겹침 피하기**(4단계, `bubble-layout.ts`): 보일 말풍선을 순위(기다림 0 > 막힘 1 > 리드 일함 2 > 멤버 일함 3 > 그 밖 4) → 먼저 보이던 쪽 → 최근 순으로 정렬하고, 각자 자리 후보를 **①가운데 ②오른쪽으로 펼침(start) ③왼쪽으로 펼침(end)** 차례로 시도해 이미 놓인 말풍선과 안 겹치는 첫 자리를 쓴다 — 6단계부터 이웃 상자와 **4px 이상** 떨어져야 안 겹친 것으로 본다(`MIN_BUBBLE_GAP_PX`, `?demo=all`에서 2px로 붙는 쌍을 재현해 잡음. 억지로 두는 기다림은 그대로 겹칠 수 있다). 상자가 사무실 밖으로 나가는 후보는 버린다. 기다림은 자리가 다 겹쳐도 숨기지 않고 ① 자리를 쓴다(그 밖 순위는 겹치면 숨김) — 단 **작은 창에서는 기다림도 겹치면 뒤 순위를 숨긴다**(`forceWaiting: false`, 5단계 — 겹친 말풍선은 어차피 못 읽고, 머리 위 "!"는 그대로 보이며 제목 띠 칩이 수를 센다). 겹침을 재는 상자 높이는 상태 테두리에 따라 다르다(`bubbleBoxHeight` — 상태 테두리 2px면 24, 아니면 22, 테두리 폭은 `status-border.ts`가 CSS와 묶음). 글 폭은 글이 바뀔 때만 잰다(`text-measure.ts`, 결과를 (글, 상태) 쌍으로 512개까지 기억, 기다림·막힘은 굵은 글꼴로). 8단계부터 글꼴 로드가 끝나면 이 기억을 새로 만든다([글꼴](#글꼴8단계)).
- **이름표도 장애물**(7단계, `bubble-layout.ts` `labels`): 보이는 이웃 이름표 상자(`LabelObstacle`)도 놓인 말풍선과 같게 본다 — 같은 후보 순서, 같은 최소 간격 4px. 주인 자신의 이름표는 빼고, 상자는 이름표 기준점(발 점) + 맞출 때 잰 폭(`width`, 강제 대체 글이면 `fallbackWidth`) × 높이 `labelBoxHeight`(줄 높이 14 + 위아래 상태 테두리)다. 이름표 왼쪽 역할 아이콘·선택 테두리는 넣지 않는다. 예외 둘: 기다림은 피할 자리가 없으면 지금처럼 ① 자리에 억지로 둔다(이름표를 덮을 수 있음). **막힘**(rank 1)은 피할 자리가 없으면 이름표 검사만 풀고 다시 고른다 — 막힘 이유는 그 말풍선에만 보여서다. 그래도 없으면 숨는다. 말풍선끼리 규칙은 그대로다. 그 밖 순위는 이름표를 덮는 자리밖에 없으면 숨는다. 상자 객체는 `overlay.ts`의 풀(`labelBoxPool`)을 틱마다 다시 채워 쓴다(캐릭터 수가 처음 늘 때만 새로 만듦). 작은 창은 이름표가 숨어 장애물이 없다.

## 글꼴(8단계)

- **IBM Plex Sans KR**(SIL OFL 1.1, 🔴 새 에셋 — [에셋 대장](../operations/asset-provenance.md)): IBM 공식 완성본 WOFF2 Regular·SemiBold 두 파일(`src/assets/fonts/`, 수정 없이 — 한글 11,172자 전부)을 저장소에 넣고 번들한다. 처음 만든 2,350자 서브셋은 OFL 수정본이 되어 예약 글꼴 이름("Plex")을 못 쓰므로 버렸다. 서브셋·이름 바꾸기를 하려면 글꼴 이름부터 바꿔야 한다.
- `styles/fonts.css`(`main.tsx`가 import): `@font-face` 둘 — 400·600, `url()`은 저장소 안 상대 경로뿐(`http`·`//` 없음 — S7), `font-display: swap`. 700(bold)을 요청하면 600으로 맞춰져 기다림·막힘 굵은 글은 SemiBold다. `body`도 같은 글꼴(브라우저 화면 h1처럼 모듈 CSS가 정하지 않은 글).
- `OVERLAY_FONT_FAMILY` = `"IBM Plex Sans KR", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`. 글꼴에 없는 글자(악센트 라틴·한자·이모지)와 로드가 막힌 때는 뒤의 시스템 글꼴로 대체된다 — Segoe UI를 `system-ui`(맑은 고딕, 역슬래시를 ₩로 그림)보다 앞에 둔다.
- **쓰는 곳**: 이름표·말풍선·기록 창·글 목록(연결 상태 줄·`글 목록` 요약 포함 — 7단계까지 고정폭 글꼴이던 곳)·다시 연결 중 표시·브라우저 화면 제목, 3D 명판·카드·`+N팀` 판 텍스처. 모든 `*.module.css`의 `font-family`가 `OVERLAY_FONT_FAMILY`와 같아야 한다(`styles/fonts.test.ts`).
- **예외 — 앱 모드 제목 띠**(`app-title-bar.module.css` `.title`·`.chip`): `"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`. 창 테두리는 OS 영역이라 Windows 제목 표시줄 지침을 따른다. `fonts.test.ts`는 이 파일 하나만 빼고, 뺄 파일이 실제로 있는지도 본다.
- **글꼴 로드 뒤 다시 재기**(`text-measure.ts` `onFontsLoaded`, `overlay.ts`): `document.fonts`의 `loadingdone`마다 말풍선 폭 측정기와 이름표 맞춤기(key별 캐시 포함)를 새로 만든다 — 다음 틱에 진짜 글꼴 폭으로 다시 잰다(로드 전에 잰 대체 글꼴 폭이 굳지 않게). `fonts`가 없으면(jsdom) 아무 일도 안 하고, `destroy`에서 듣기를 멈춘다.
- **명판 그리기 시점**(`render3d/sign-fonts-ready.ts`, `three-renderer.ts`의 `setBoard`): `document.fonts.load`로 400·600을 먼저 불러온다(`Promise.allSettled`). 준비 전 `setBoard`는 마지막 board만 쌓아 두고, 준비되면(로드가 거부돼도) 한 번 그린 뒤로는 바로 그린다 — 캔버스 `fillText`는 그 순간의 글꼴로 굳기 때문이다. 거부돼도 대체 글꼴로 그려 빈 판이 되지 않는다.

## 최근 기록 창(6단계)

캐릭터나 이름표를 누르면 그 에이전트의 최근 말풍선 글을 작은 창으로 본다. **보기만 한다** — 누르기는 화면 안 콜백(`onSelect`)만 부르고 서버·Claude Code·앱 브리지로 아무것도 보내지 않는다.

- **모으기**(`lib/office/agent-history.ts`): React 밖 모듈이 스토어를 구독해 `agents`가 바뀔 때마다 key마다 보이는 말풍선 글(`visibleBubbleText` — 빈 글은 건너뜀)로 `{ at: updatedAt, status, text }`를 더한다. 7단계부터 바로 앞 줄과 **글과 `updatedAt`이 둘 다 같으면** 더하지 않는다 — 다시 연결한 snapshot은 서버가 같은 행을 같은 `updatedAt`으로 보내 걸러지고, 같은 명령을 두 번 돌리면 두 줄이다. 단 바로 앞 줄과 글이 같고 **둘 다 `waiting`**이면 `updatedAt`이 달라도 더하지 않는다(같은 기다림이 이어진 것 — 질문 창 하나에 `PreToolUse`·`PermissionRequest`, 승인 창 하나에 `PermissionRequest`·`Notification`이 같은 글로 연달아 온다). 그래서 같은 질문을 연달아 두 번 하면 한 줄이다. key마다 **10줄**(`HISTORY_MAX`, 오래된 것부터 버림). snapshot에서 빠진 key는 지우고, 다시 연결해 같은 snapshot이 와도 겹쳐 쌓이지 않는다. 바뀐 게 없으면 같은 Map을 돌려줘 알림이 없다. 화면 메모리에만 둔다([보안 S6](../security/local-data.md#s6-저장)). 만들고 놓는 것은 `use-history-panel.tsx`의 effect.
- **누르기**(`features/office/office-pick.ts`): 장면 `host`의 click을 듣는다. 누른 요소에서 `[data-agent-key]`(이름표 버튼·역할 아이콘)를 먼저 찾고, 없으면 몸 판정(`lib/render/character-pick.ts` — 머리 점~발 점 세로, 폭 12 논리 px 상자, 겹치면 발 y가 큰(화면 앞) 쪽. three `Raycaster`는 쓰지 않는다)을 한다. 아무도 없으면 `onSelect(null)` → 창이 닫힌다. 작은 창은 이름표가 숨어 몸 판정만 쓴다.
- **창 안 누르기는 무시**: 기록 창도 `host` 안에 그려지므로, 창 루트(`data-history-panel`) 안에서 난 click과, 창 안에서 누르기(`pointerdown`)를 시작한 포인터 click(글을 끌어 고르다 밖에서 놓음 — click이 공통 조상에서 난다)은 장면 판정으로 보내지 않는다. 키보드로 낸 click(`detail` 0 — 이름표 Enter·Space)은 그대로 처리한다.
- **창**(`features/office/history-panel.tsx`, `role="dialog"`): 머리는 팀 색 띠 + 역할 글(리드는 ` · <브랜치 전체>`) + 프로젝트 이름 + 상태 말(`일하는 중`·`기다림`·`끝냄`·`쉼`·`막힘`) + 닫기 ×. 역할·브랜치 글과 프로젝트 이름은 7단계부터 **가운데 줄임**이다(`history-head-text.tsx` — `.headText` 칸 폭 `clientWidth`를 `useLayoutEffect`·`ResizeObserver`로 재 `middleEllipsis`, 폭 재기는 `OffscreenCanvas` 12px·역할은 굵게). 줄였으면 줄인 글은 `aria-hidden` + `title`(전체 이름), 전체 글은 눈에만 숨긴 `.srOnly`라 화면 읽기 도구는 늘 전체 이름을 읽는다(제목 띠 칩 `.long`·`.short`와 같은 방식). 안 줄였으면 글 하나뿐이다. 몸은 최신 줄이 위, 줄마다 상대 시간(`relative-time.ts` — 1분 미만·미래 `방금`, `N분 전`, `N시간 전`, 열린 동안 30초마다 다시)과 글. 기다림·막힘 줄은 상태색 점(`role="img"` + `aria-label`). 줄이 없으면 "아직 기록이 없어요". 글은 React 텍스트로만(S5), 긴 줄은 줄바꿈해 다 보인다. 한 번에 하나만 열린다.
- **닫기**: `Esc`, 창 밖 `pointerdown`, ×, 그 에이전트가 사라질 때. 사라질 때는 고른 key도 비워 같은 key가 다시 와도 저절로 안 열린다.
- **자리·크기**(`history-placement.ts` `placeHistoryPanel`): 누른 캐릭터 머리 점의 오른쪽(+16)을 먼저, 넘치면 왼쪽(−16 − 폭), 둘 다 안 되면 안쪽 여백 8px. 세로는 머리 점 − 8에서 시작해 아래로 넘치면 위로 민다. 크기는 어림하지 않고 **실제로 잰 값**이다 — 창이 `useLayoutEffect`(그리기 전)와 `ResizeObserver`로 `offsetWidth`·`offsetHeight`를 재 알리고(`onSize`), 사무실 영역 크기가 바뀌어도 다시 맞춘다. CSS는 폭 `min(288px, 100% − 16px)`, `max-height: calc(100% − 16px)`(사무실 높이 안), 세로 flex에 몸만 `max-height: 220px`·`min-height: 0`·`overflow-y: auto`로 넘치면 스크롤(`history-panel-css.test.ts`가 묶음). 캐릭터가 걸어가도 창은 따라가지 않는다. 쌓임은 오버레이(`z-index: 1`) 위 `2`.
- **포커스**: 열리면 닫기 버튼에 포커스, 닫히면 열기 전 포커스(이름표로 열었으면 그 버튼)로 돌아간다 — 단 포커스가 이미 창 밖 다른 곳(키보드로 옮겨 간 다른 이름표 등)에 있으면 빼앗지 않는다. 에이전트가 바뀌면 `key`로 새 창을 그려, 돌아갈 곳이 지금 창을 연 이름표가 된다.

## 데모 모드

- 개발 서버에서만, 쿼리 `?demo=all`(여러 상태를 한 화면에) 또는 `?demo=cycle`(메인 하나가 상태·활동을 차례로 바꿈)로 들어간다. `import.meta.env.DEV`가 아니면 쿼리를 무시한다.
- `lib/office/demo-store.ts`는 `app.tsx`가 동적 `import()`로만 불러 **프로덕션 번들에 들어가지 않는다**.
- 데모 모드일 때는 연결 상태 줄에 "데모" 표시를 붙인다.
- 4단계부터 두 데모 모두 팀 장면을 보여 준다 — `?demo=all`은 구역 4개(보이는 팀 모두 급함) + 숨은 팀 2(하나는 기다림 → `!+2팀`) + 소파에서 쉬는 리드 하나, `?demo=cycle`은 메인 순환(14가지, `DEMO_CYCLE_LENGTH`) 위에 팀 바꾸기·쉬기 대본을 더한다. 기본 주기 **8000ms**(`createDemoStore`의 `periodMs`) — 넓어진 사무실에서 가장 먼 구역까지 걷는 시간 + 표시 600ms를 더한 값.
- 5단계 `?demo=all`은 디자인 확인용 장면을 더 담는다 — 긴 팀 이름(`demo-quarterly-report-service`, 9단계부터 명판 가운데 줄임 `DEMO-QU…SERVICE`), 같은 구역 리드 둘(브랜치 `main`·`stage-5/office-3d`, 하나는 위임 중·하나는 기다림), 막힘 `막힘: rate_limit`(표시 `막혔어요 · 사용량 한도`), 역슬래시 경로 `src\auth.ts`(₩로 안 보이는지), 질문 기다림 `답을 기다림`. `demo-all.test.ts`가 상태(waiting·done·failed)와 일하는 중 활동이 빠지지 않았는지 본다(4단계 완료 기준 "모든 활동이 어딘가에").

## 글 목록 묶기·정렬(`features/event-list/event-list.tsx`)

2단계부터는 사무실 화면 아래 접힌 `<details>`(기본 닫힘, 요약 "글 목록")로 들어간다 — 사무실이 그리지 못한 7번째 너머 캐릭터, 스크린리더용 텍스트 대안, 디버깅 용도.

- 세션(`sessionId`)별로 묶는다. 묶음 제목(`folder` — 4단계부터 프로젝트 이름·브랜치)은 **메인 행**(`agentId === null`)에서 가져오고, 메인 행이 없으면 그 세션의 첫 행에서 가져온다.
- 묶음 안 행, 묶음 자체 모두 **기다림(`waiting`)이 있는 쪽이 위**로 가게 정렬한다(안정 정렬 — `waiting` 여부가 같으면 원래 순서를 유지한다).
- 행의 상태 칸은 `waiting`일 때만 굵게(`<strong>`) 그린다.
- 브라우저 모드 사무실 아래에서는 `showConnection={false}`로 글 목록 쪽 연결 상태 줄을 뺀다(6단계 — 위 연결 상태 줄 하나만).

## 바깥 자원

- 글꼴·그림·스크립트는 저장소에 넣고 번들한다. 외부 CDN·분석 스크립트 금지([보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기)). 8단계 글꼴도 저장소 WOFF2를 상대 경로로만 가리킨다([글꼴](#글꼴8단계)) — 빌드에서 `/assets/…woff2` 같은 출처 파일로 나간다(4 KiB보다 커서 `data:`로 박히지 않음).
- 새 에셋은 [에셋 출처 대장](../operations/asset-provenance.md)에 먼저 적는다. example-repo 저장소의 에셋은 쓰지 않는다.

## 코드

- TypeScript strict, `any` 금지.
- `src/`에는 Node 타입·전역이 들어가지 않는다 — `vite.config.ts` 같은 설정 파일은 별도 `tsconfig.node.json`으로 나누고, 루트 ESLint의 `globals.node`도 web `src/`에서 뺀다. 예외(5단계): Node `fs`로 파일 글을 직접 읽는 테스트 일곱 — `lib/render3d/asset-files.test.ts`·`lib/render/overlay-css.test.ts`·`features/office/app-title-bar-css.test.ts`·`features/office/history-panel-css.test.ts`(6단계)·`features/office/office-view-css.test.ts`·`assets/fonts/asset-files.test.ts`·`styles/fonts.test.ts`(8단계) — 는 `tsconfig.json`의 `exclude`에서 빼고 `tsconfig.node.json`의 `include`에 넣으며, ESLint `projectService.allowDefaultProject`에 적는다. 새로 더할 때도 세 곳을 함께 고친다. 8단계에 이 목록이 typescript-eslint 기본 상한 8을 넘어 `maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 9`로 올렸다(더 늘 때 전용 glob으로 옮길지는 [남은 일](../roadmap.md#8단계에서-남은-것)).
