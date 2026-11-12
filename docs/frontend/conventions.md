# 프론트엔드 개발 컨벤션

화면 기술은 0단계에서 정했다([ADR 002](../adr/002-stage-0-stack.md)): **Vite 8 + React 19 SPA**, 렌더러는 **PixiJS 8**을 `useEffect` 안에서 명령형으로 사용(`@pixi/react` 없이, 2단계에서 설치 — Pixi 자체 ticker가 렌더 루프). 아래는 그 결정과 기술과 관계없이 지키는 규칙이다.

---

## 구조

- 라우트(페이지) 파일과 화면 코드를 나눈다. 화면별 코드는 `features/<화면>/`, 여러 화면이 같이 쓰는 UI는 `components/`, 로직은 `lib/`(렌더러는 `lib/render/`)에 둔다.
- 화면끼리는 서로 가져다 쓰지 않는다. 둘 이상이 쓰면 `components/`나 `lib/`로 옮긴다.
- 파일·폴더 이름은 kebab-case(`office-scene.ts`), 컴포넌트·타입 이름은 PascalCase(`OfficeScene`).
- 이벤트 타입은 `packages/shared`에서만 가져온다. 화면에서 이벤트 모양을 따로 정의하지 않는다.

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
- 확대는 정수 배율로만 한다(1×·2×·3×…). 화면 크기에 맞출 때도 정수 배율 중 가장 큰 것을 고른다.
- 캐릭터·물건의 좌표는 정수 픽셀로 반올림해 그린다(번짐 방지).
- 렌더 루프는 하나만 둔다 — PixiJS의 ticker. 탭이 안 보이면 멈춘다.
- 타일 크기는 **16×16**, 정수 3~4배 확대(2단계에서 에셋과 함께 확정).
- 짧은 활동은 화면에서 최소 ~300ms는 보여 준다 — 빠른 도구가 깜빡이지 않게(2단계 규칙).
- 패널(말풍선 바깥 UI) 스타일은 **CSS Modules**(Vite 내장, 의존성 없음).

## 말풍선

- **DOM 오버레이**(캐릭터 좌표에 맞춘 요소)에 **`textContent`만** 적는다. `innerHTML`·`dangerouslySetInnerHTML` 금지([보안 S5](../security/local-data.md#s5-화면에-그리기)). 캔버스(PixiJS) 위에 글자를 직접 그리지 않는다 — 한글 비트맵 글꼴은 11,172자라 비현실적이고, DOM 규칙 하나로 S5를 지킬 수 있다.
- 비밀값 가리기는 서버가 한다. 화면은 받은 글을 그대로(길이만 줄여) 그린다.

## 글 목록 묶기·정렬(`features/event-list/event-list.tsx`)

2단계에서 사무실로 다시 그릴 자리라 지금은 단순한 목록으로만 둔다.

- 세션(`sessionId`)별로 묶는다. 묶음 제목(폴더·브랜치)은 **메인 행**(`agentId === null`)에서 가져오고, 메인 행이 없으면 그 세션의 첫 행에서 가져온다.
- 묶음 안 행, 묶음 자체 모두 **기다림(`waiting`)이 있는 쪽이 위**로 가게 정렬한다(안정 정렬 — `waiting` 여부가 같으면 원래 순서를 유지한다).
- 행의 상태 칸은 `waiting`일 때만 굵게(`<strong>`) 그린다.

## 바깥 자원

- 글꼴·그림·스크립트는 저장소에 넣고 번들한다. 외부 CDN·분석 스크립트 금지([보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기)).
- 새 에셋은 [에셋 출처 대장](../operations/asset-provenance.md)에 먼저 적는다. example-repo 저장소의 에셋은 쓰지 않는다.

## 코드

- TypeScript strict, `any` 금지.
- `src/`에는 Node 타입·전역이 들어가지 않는다 — `vite.config.ts` 같은 설정 파일은 별도 `tsconfig.node.json`으로 나누고, 루트 ESLint의 `globals.node`도 web `src/`에서 뺀다.
