# 3단계 설계 — 트레이 데스크톱 앱

- 날짜: 2026-11-14
- 범위: [로드맵 3단계](../../roadmap.md) — 트레이 상주 Electron 앱, 기다림 OS 알림, 작은 사무실 창, `/ws` 읽기 토큰, 2단계에서 넘긴 조건
- 영향: **새 앱 `apps/desktop`**, server(정적 화면 서빙·`/ws` 토큰·허용 Origin·제어 문자 가리기), web(토큰 붙이기·앱 모드 화면·기기 픽셀 배율·작은 창 말풍선·캐시 비우기). shared·hooks(hook 스크립트·설치기)는 바꾸지 않는다 — hook을 다시 설치할 필요가 없어야 한다.
- 승인 필수 영역 🔴: 새 의존성 4개(`electron`·`electron-vite`·`electron-builder`·`@electron/fuses`, 모두 devDependencies), `/ws` 읽기 토큰·허용 Origin 추가(Origin·Host 검사 규칙), 새 에셋(트레이 아이콘 — 직접 그림, 에셋 대장 먼저), 앱 설정 파일이라는 두 번째 디스크 위치(보안 규칙 S6에 적음 — 이벤트는 저장하지 않음).
- 빌더 점검(2026-11-14) 4건 반영: 개발 모드 토큰은 디스크 대신 환경 변수(§3.4), 설정 위치는 Electron `userData`(§3.7), 서버 구독 API(§3.5), Vite 프록시 순서 문제 없음(환경 변수라서).
- 사용자는 조사 근거로 제안해 달라고 했고(2026-11-14), 아래 제안에 "응 알겠어"로 동의했다. 결정은 모두 조사 근거로 내가 정했다.

## 1. 왜

이 앱은 다른 일을 하다가 곁눈질하는 관제판이다. 지금은 터미널에서 `pnpm dev`를 켜고 브라우저 탭을 열어 둬야 볼 수 있다. 3단계는 **터미널 없이 트레이에 늘 떠 있고, 누군가 나를 기다리기 시작하면 알려 주는** 앱으로 만든다. 핵심은 여전히 "기다림을 놓치지 않기"다. 사업 확장 시 터미널을 모르는 사용자도 쓸 수 있는 모양이기도 하다([메모 — 트레이 앱 결정](../../roadmap.md)).

## 2. 목표 · 비목표 · 반목표

**목표**
- 앱 하나를 실행하면 서버가 안에서 뜨고, 트레이 아이콘이 상태를 보이고, 누르면 작은 사무실 창이 뜬다.
- 누군가 기다리기 시작하면 OS 알림이 한 번 온다.
- 화면 공유·다른 프로그램이 사무실을 엿보지 못하게 `/ws`에 읽기 토큰.
- 2단계에서 넘긴 조건: 기기 픽셀 기준 정수 배율, 작은 창(1배율) 말풍선, 창 높이 예산, 그림 캐시 비우기, 글 방향 제어 문자 가리기.

**비목표**
- macOS·Linux 패키징·확인(구조만 막지 않게, 빌드는 나중).
- 자동 업데이트, 코드 서명, 승인 버튼(보기만).
- 여러 세션 팀 자리·말풍선 겹침 피하기(4단계).

**반목표 (돌아가도 실패)**
- 알림이 너무 자주 와서 끄게 된다(끝날 때마다, 같은 세션이 연달아 기다릴 때마다).
- 앱이 켜져 있는 것만으로 배터리·CPU를 먹는다.
- 앱을 깔았더니 Claude Code가 느려지거나 hook을 다시 설치해야 한다.
- 브라우저로 `127.0.0.1:4280`을 열면 누구나 사무실(말풍선)을 볼 수 있다.

## 3. 정한 것 (조사 근거, 2026-11-14)

### 3.1 앱 뼈대
| 결정 | 내용 | 근거 |
|---|---|---|
| Electron | **45.x**(조사 시 최신 45.3.2, Node 24.22·Chromium 156) | 저장소 Node 24와 같은 계열([releases](https://releases.electronjs.org/)) |
| 개발·번들 | **electron-vite** — main·preload·renderer를 Vite로 | 화면이 이미 Vite, 2026 Electron+Vite 표준 출발점 |
| 설치 파일 | **electron-builder**(Windows NSIS) | 주간 약 600만·★1.4만, 사실상 표준. Forge는 pnpm `node-linker=hoisted`를 모노레포 전체에 강제해 차선 |
| pnpm 문제 회피 | main 프로세스를 **한 파일로 번들**(Hono·ws·서버 코드 포함), 설치 파일에 `node_modules`를 넣지 않음 | 저장소 pnpm 설정을 그대로 둠 |
| 서명 | 당분간 없음 | 개인·로컬 앱. 2024-08부터 EV도 SmartScreen 즉시 신뢰 아님. 첫 실행 경고 1회 가능 |
| 단일 인스턴스 | `requestSingleInstanceLock` — 두 번째 실행은 기존 창을 연다 | Electron 표준 |

### 3.2 보안 (Electron 공식 체크리스트 + fuses)
- 모든 창: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity` 그대로.
- CSP: `default-src 'self'; connect-src 'self' ws://127.0.0.1:<port>; img-src 'self' data:; style-src 'self' 'unsafe-inline'`(빌더가 화면 필요에 맞게 최소로 — 인라인 스크립트 금지는 지킴).
  - 구현 반영(Ruling 15): 실제로는 `base-uri 'none'; form-action 'none'`을 더해 이 문자열보다 엄격하게 굽는다(화면이 둘 다 안 씀) — `apps/desktop/src/main/app-security.ts`. `electronFuses`의 `grantFileProtocolExtraPrivileges`도 끈다(앱이 `file://`을 쓰지 않음).
- `setWindowOpenHandler(() => ({ action: 'deny' }))`, `will-navigate`로 앱 주소 밖 이동 차단, `setPermissionRequestHandler`로 모든 권한 거부.
- preload는 `contextBridge`로 **함수만** 노출(§3.4). IPC는 보내는 프레임이 앱 주소인지 확인.
- `@electron/fuses`: RunAsNode 끔, `EnableNodeCliInspectArguments` 끔, `EnableNodeOptionsEnvironmentVariable` 끔, `OnlyLoadAppFromAsar`·asar 무결성 켬.
- 바깥으로 보내는 것 없음(S7): Electron·빌더의 텔레메트리 없음 확인, 앱은 외부 URL을 열지 않는다.

### 3.3 창이 화면을 불러오는 방식
- **앱 안의 서버가 빌드된 화면(`apps/web/dist`)도 함께 내보내고, 창은 `http://127.0.0.1:4280/`을 연다.**
  - `file://`은 Electron 공식 비권장. 커스텀 프로토콜(`app://`)은 서버가 없는 앱 전제라 우리 구조에선 고칠 곳만 늘어남.
  - Origin 형태(`http://127.0.0.1:<port>`)가 지금과 같아 S1·S2 검사를 그대로 다시 쓴다.
- 서버의 허용 Origin은 **"화면 포트들"의 목록**이 된다: 개발 모드 `[4281]`, 앱 모드 `[4280]`(자기 자신). 🔴
- 정적 서빙은 이미 쓰는 `@hono/node-server`의 `serve-static`(새 의존성 없음). `/events`·`/ws` 경로와 겹치지 않게, 화면 파일만, 디렉터리 밖 경로(`..`) 차단은 라이브러리 기본 + 테스트로 확인.
- 포트는 지금처럼 **4280 고정**(설치기가 `server.json`에 적은 값을 hook이 씀). 이미 쓰고 있으면(개발 서버가 떠 있음 등) 앱은 트레이를 "오류" 상태로 두고 메뉴·툴팁에 "4280 포트를 다른 프로그램이 쓰고 있어요"를 보인다(조용히 죽지 않음).

### 3.4 `/ws` 읽기 토큰 🔴
- **hook 토큰과 따로 둔다**(쓰기 권한과 읽기 권한 분리 — 하나가 새도 다른 하나는 안전).
- 앱 모드: main 프로세스가 **실행마다 새로 32바이트 난수**를 만들어 메모리에만 둔다(디스크 X). preload가 `window.agentOffice.readToken()` **함수 하나**만 노출. 화면은 그 값을 WS 주소 쿼리 `?token=`로 붙인다.
  - 브라우저 WebSocket은 헤더를 못 붙이고, OWASP는 `Sec-WebSocket-Protocol`에 토큰을 싣지 말라고 한다. 우리 서버는 요청 URL을 기록하지 않아 쿼리가 샐 길이 없다(S4·S6).
  - 결과: 브라우저로 `127.0.0.1:4280`을 열어도 토큰이 없어 볼 수 없다 — 앱 창만 본다.
- 서버: `startServer`에 `readToken?: string` 옵션. 주어지면 `/ws` 업그레이드에서 Origin·Host 검사 **뒤에** 상수 시간 비교로 확인, 틀리면 거절(이유는 버린 이벤트 카운터처럼 이유별 수만). 주어지지 않으면 지금처럼(Origin·Host만).
- 개발 모드(`pnpm dev` — 서버 4280 + Vite 4281 + 브라우저): **디스크에 쓰지 않는다**(설치기 `--purge`가 아는 파일 목록을 바꾸지 않으려고 — hooks 무변경). 루트 `pnpm dev`가 작은 시작 스크립트로 실행마다 읽기 토큰을 만들어 **환경 변수 `AGENT_OFFICE_READ_TOKEN`**으로 `turbo run dev`에 넘기고(turbo.json에 통과 환경 변수로 등록), 서버 `main.ts`는 그 값을 `readToken`으로, **Vite 개발 서버는 `/ws`를 4280으로 프록시하며 같은 값을 붙인다.** 화면(브라우저)은 같은 출처 `/ws`에 붙고 토큰을 모른다. 환경 변수가 없으면 서버는 스스로 난수 토큰을 만든다(그러면 아무도 못 봄 — 안전한 쪽). 개발 서버는 개발용이라 "Vite 4281에 붙는 로컬 프로세스는 볼 수 있다"를 한계로 문서에 적는다.
- 화면 코드는 두 모드 모두 **같은 출처의 `/ws`**에 붙는다(개발: Vite 프록시, 앱: 서버 자신). 브리지(`window.agentOffice`)가 있으면 토큰을 붙인다.

### 3.5 알림 — 기다림을 놓치지 않게
| 항목 | 결정 | 근거 |
|---|---|---|
| 무엇을 | **기다림 시작**(어떤 캐릭터가 `waiting`으로 바뀐 순간)만 OS 알림. 끝남은 기본 끔 | Codex CLI·Cursor 등 대부분 끝남 알림은 꺼 둠, 알림 피로 |
| 빈도 | 같은 key가 **15초 안에** 다시 기다리면 알림 생략. 앱 시작 직후 첫 스냅샷의 기다림은 알리지 않음 | 알림 피로 일반 권고(묶기·쓰로틀) |
| 문구 | 제목 `에이전트 사무실`, 본문 `<이름표> — <말풍선>` (예: `invoice-api — 질문에 답을 기다려요`). 말풍선은 서버가 이미 가린 글, 80자 | "누가·무엇을" 관례, S4 |
| 클릭 | 사무실 창을 열고 앞으로 | Windows는 다른 프로그램(터미널) 창을 강제로 앞으로 못 가져옴 |
| 소리 | Windows 기본(앱이 따로 안 냄), 방해 금지·집중 모드 존중(우회 안 함) | OS 관행 |
| 설정 | 2개: 기다림 알림(기본 켬), 끝남 알림(기본 끔) | 최소 설정 |
| Windows | `app.setAppUserModelId(<앱 ID>)` 필수 — 없으면 설치판에서 알림이 안 뜸. **설치판으로 확인** | Electron 문서 |

구현 반영(Task 9 security·Ruling 17): "문구" 행은 실제와 다르다. Windows 알림 센터가 알림 내용을 디스크(알림 기록)에 남겨 S6을 OS가 대신 어기게 되므로, 실제 본문은 이벤트 글(이름표·말풍선)을 넣지 않고 **고정 문구 + 기다리는 수**만 담는다 — "기다리는 에이전트가 있어요"·"기다리는 에이전트가 N명 있어요"(`apps/desktop/src/main/notify-decider.ts`). 같은 틱에 여럿이 기다리면 알림 하나로 묶는다.

- 알림은 main 프로세스가 결정한다(창이 숨겨져도 동작해야 하므로). main은 서버 상태를 **직접**(같은 프로세스) 읽는다. WS를 한 번 더 열지 않는다.
- 서버 공개 API: `RunningServer`에 `subscribe(listener: (agents: readonly AgentView[]) => void): () => void`를 더한다 — 구독 즉시 현재 목록으로 한 번 부르고, 이후 상태가 바뀔 때마다(화면에 보내는 upsert·remove·sweep과 같은 시점) 바뀐 뒤의 전체 목록으로 부른다. 목록은 화면에 보내는 것과 같은 `AgentView`(이미 가린 글). 이 서버 변경이 데스크톱 작업보다 먼저다(계약 변경은 하나씩).

### 3.6 트레이
- 상태 4가지: **없음**(회색, 빈 책상), **일함**(초록, 타이핑 손), **기다림**(노랑 #ffd23f — 화면과 같은 노랑, 손 든 실루엣), **오류**(빨강 ×, 서버를 못 띄움). 색뿐 아니라 **모양도 다르다**(색약 대비). 우선순위: 오류 > 기다림 > 일함 > 없음.
- 아이콘은 직접 그린 픽셀아트(16·20·24·32px, Windows 고DPI ICO/PNG) — 2단계 픽셀 배열 형식을 그대로 써서 빌드 때 PNG/ICO로 굽거나 런타임에 `nativeImage`로 만든다(빌더가 정함, 새 의존성 없이). 🔴 에셋 대장 먼저.
  - 구현 반영: 실제로는 **16·32px** 둘만 그려(`trayIconRgba`, `apps/desktop/src/main/tray-icons.ts`) 16px을 기본 비트맵으로, 32px을 `scaleFactor: 2` 표현(`addRepresentation`)으로 런타임에 `nativeImage`를 만든다 — 20·24px은 안 그렸다.
- 툴팁: `에이전트 사무실 — 기다림 2 · 일함 1`(상태를 글로).
- 왼쪽 클릭: 창 열기/닫기(토글). 오른쪽 클릭 메뉴: 창 열기 · 항상 위(체크) · 기다림 알림(체크) · 끝남 알림(체크) · 로그인 시 시작(체크, 기본 꺼짐) · 끝내기.

### 3.7 사무실 창
- **배율은 기기 픽셀 기준 정수**: 배율 = `max(1, floor(min(W·dpr/320, H·dpr/192)))`, 캔버스 backing store = 320×배율 · 192×배율, CSS 크기 = backing/dpr. PixiJS는 `resolution`에 dpr을 맞춰 CSS 크기와 backing이 일치하게(빌더가 Pixi 옵션으로 정확히). `devicePixelContentBoxSize`(없으면 dpr 계산)와 `matchMedia('(resolution: …)')`로 DPR 변화 감지. 오버레이(말풍선) 좌표 = 논리 × 배율 / dpr(CSS px). Windows 125%·150%에서 픽셀이 고르게(2단계 조건). 웹(브라우저)에서도 같은 코드.
- **창 크기**: 기본 2배(기기 픽셀 640×384 → CSS 크기는 dpr로 나눔), 메뉴·단축으로 1·2·3배 프리셋은 4단계 이후(지금은 사용자가 창 크기를 바꾸면 그에 맞는 가장 큰 정수 배율, 남는 공간은 바닥색).
  - 구현 반영(4단계): 사무실이 480×288로 넓어져 기본 창은 기기 픽셀 **960×576**(2배) + 제목 띠 32, 최소 **480×288** + 띠 32.
  - 구현 반영(5단계): 기본 창은 기기 픽셀이 아니라 **CSS 960 × (576 + 32)**(OS 화면 배율과 무관 — 250%에서 기기 픽셀 기준 크기가 작은 창 규칙에 걸리던 문제), 최소 CSS 480 × (288 + 32). 저장 파일에 `version`(2)을 적고, `version`이 없는 이전 판 저장값이 기본 크기보다 작으면 새 기본으로 연다(`window-state.ts`). 위 "배율은 기기 픽셀 기준 정수" 규칙도 5단계 3D 렌더러에서 없어졌다([ADR 004](../../adr/004-stage-5-three-renderer.md)).
- **앱 창에는 사무실만**: 제목·연결 상태 줄·글 목록을 빼고, 연결 상태는 사무실 구석 작은 표시(연결됨이면 안 보이고, 끊기면 "다시 연결 중" 작은 글자). 글 목록은 개발용 브라우저 화면에만(웹 화면이 "앱 모드"를 브리지 유무로 안다).
- **창 모양**: 테두리 없음(`frame: false`), 사무실 그림 전체가 끌기 영역(`-webkit-app-region: drag`), Windows 11 둥근 모서리 유지(투명 창 아님). 크기 조절 가능, 최소 320×192 CSS px.
  - 구현 반영(4단계): `frame: false` 대신 `titleBarStyle: "hidden"` + `titleBarOverlay`로 Windows 기본 창 버튼을 띄운다 — 위 32px이 제목 표시줄 띠(왼쪽 아이콘 + 제목, 끌기 영역은 이 띠만)이고 그 아래가 사무실. 최대화를 켠다(이전엔 막았었다). 버튼 띠와 겹치는 말풍선을 아래로 밀던 방식(Ruling 24, `overlay-titlebar.ts`)은 없앴다 — 창 크기 자체에 띠 몫을 더해 겹치지 않게 했다.
- **항상 위**: 메뉴 체크, 켜면 `setAlwaysOnTop(true, 'screen-saver')`(Windows에서 `floating`은 테두리 없는 창에서 버그 — [electron#18933](https://github.com/electron/electron/issues/18933)).
- **위치·크기 기억**: 직접 구현 — Electron 표준 설정 폴더 `app.getPath('userData')`(Windows `%APPDATA%\<앱 이름>`)의 `window-state.json`에 `{x, y, width, height, alwaysOnTop}`, 복원 시 그 영역이 어느 모니터에도 없으면 기본 위치(주 모니터 오른쪽 아래). 설정(알림 2개·로그인 시작)도 같은 폴더 `settings.json`. **에이전트 이벤트·말풍선·폴더 이름은 저장하지 않는다**(S6). 이것은 hook 홈 폴더(`~/.agent-office/`)와 다른 두 번째 디스크 위치이므로 보안 규칙 S6에 "앱 설정 파일(이벤트 없음)"으로 적는다 🔴, NSIS 제거 프로그램이 이 폴더도 지운다(`deleteAppDataOnUninstall`).
  - 구현 반영(Ruling 14): `<앱 이름>`은 §107이 말한 "앱 ID"(`com.agent-office.app`)가 아니라 **productName**(`agent-office`, `%APPDATA%\agent-office`)이다 — 이 §3.7(제거 프로그램이 이 이름의 폴더를 지움)과 맞춘 쪽. §107은 정정 대상.
  - 구현 반영(Ruling 22): 저장·복원 기준은 `getBounds`(창 전체)가 아니라 **`getContentBounds`/`setContentBounds`**(내용 영역)다 — 분수 배율(125%·150%)에서 테두리 없는 창은 `getBounds`가 준 값보다 1~2px 크게 만들어져, 창 전체 기준으로 저장하면 열 때마다 창이 조금씩 커졌다.
- **닫기 = 숨기기**(`close` 막고 `hide`), 끝내기는 메뉴에서만. 숨기면 그리기 루프 멈춤(`visibilitychange` + main이 보내는 숨김/보임 신호 둘 다), `backgroundThrottling` 기본 켬.
- **작은 창(1배율) 말풍선**: 말풍선 최대 폭을 배율에 비례(`min(192, 사무실 CSS 폭 × 0.3)`), 1배율에서는 **기다림·막힘 말풍선만** 보이고 일하는 중 말풍선은 숨김(2단계 조건).

### 3.8 남은 일 같이 끝내기
- **그림 캐시 비우기**: 렌더러의 캐릭터 텍스처 캐시에서 **사라진 key의 모습**이 더 이상 쓰이지 않으면(그 모습을 쓰는 캐릭터가 없음) 텍스처를 놓는다. 상한도 둔다(예: 512개 넘으면 오래 안 쓴 것부터).
- **서버 가리기**: 말풍선·이름표로 나가는 글에서 글 방향 제어 문자(U+202A–202E, U+2066–2069)와 그 밖의 눈에 안 보이는 서식 문자(U+200B–200F, U+FEFF)를 지운다. `redactAndTruncate`의 마지막 단계.
  - 구현 반영(Task 2 security·Ruling 2·3): "마지막 단계"는 실수였다 — 지우기를 가리기 **뒤**에 두면, 핵심어 글자 사이에 보이지 않는 문자를 끼워 가리기 정규식을 피하고 화면에선 원문이 다시 이어 보이는 수법(끼워 가리기 회피)이 가능했다. 그래서 `redact()`의 **첫 단계**(가리기 전)로 옮기고, `redactAndTruncate`는 지우기→가리기→자르기 순서다. 지울 집합도 수작업 나열에서 `\p{Cf}` ∪ `Default_Ignorable_Code_Point` ∪ C0·C1(탭·LF·CR 제외) − 변형 선택자(U+FE00–FE0F)로 넓혔고, 변형 선택자는 ASCII 글자·숫자·`_`·`-` 바로 뒤일 때만 지우되 키캡 결합 문자(U+20E3)가 이어지면 남긴다 — [보안 규칙 S4](../../security/local-data.md#s4-비밀값-가리기) 참고.

## 4. 앱 구조
- `apps/desktop/` — `src/main/`(앱 수명주기·트레이·창·알림·설정 저장·서버 시작), `src/preload/`(브리지), `electron.vite.config.ts`, `electron-builder.yml`(또는 `package.json`의 build). 렌더러는 **따로 만들지 않고** `apps/web` 빌드 결과를 서버가 서빙.
- 서버는 `@agent-office/server` 워크스페이스 패키지로 `startServer`를 내보내 main이 import(지금은 내보내기가 없음 — `exports` 추가). main 번들에 서버 코드가 들어간다.
- 화면 빌드 결과 위치는 패키징 때 `resources/web`으로 복사, 서버의 `startServer`가 `staticDir` 옵션을 받는다(주어지면 그 폴더를 `/`에 서빙, 아니면 지금처럼 정적 서빙 없음).
- 앱 ID: `com.agent-office.app`(AppUserModelId·단일 인스턴스).
  - 구현 반영(Ruling 14): 이 문장의 "`userData` 폴더 이름"은 정정한다 — `userData` 폴더는 앱 ID가 아니라 **productName**(`agent-office`)으로 정해진다(§3.7과 일치시킨 쪽, 내부 모순이었음).

## 5. 제약
- CLAUDE.md·보안 규칙 S1~S8 그대로. 특히 서버는 127.0.0.1만, hook은 그대로, 화면은 텍스트로만, 이벤트는 메모리에만, 바깥으로 보내지 않음.
- 새 의존성은 위 4개(devDependencies)뿐. 런타임 의존성 추가 없음.
- TypeScript strict, `any` 금지, kebab-case.
- 개발 흐름(`pnpm dev` + 브라우저)은 계속 돈다.

## 6. 확인 방법
- 단위 테스트: 서버 — 정적 서빙(경로 밖 차단·`/ws`·`/events`와 안 겹침), 읽기 토큰(맞음·틀림·없음·순서는 Origin/Host 뒤), 허용 Origin 목록, 제어 문자 가리기. 화면 — 기기 픽셀 배율(dpr 1·1.25·1.5·2), 오버레이 좌표, 1배율 말풍선 규칙, 토큰 붙이기(브리지 있음/없음), 앱 모드 화면 구성, 캐시 비우기. 데스크톱 — 알림 결정(기다림 시작·15초·첫 스냅샷 제외·끝남 설정), 트레이 상태 우선순위, 창 상태 복원(모니터 밖이면 기본 위치), 설정 저장 — Electron 없이 순수 함수로.
- 설치판 확인(컨트롤러): electron-builder로 Windows 설치 파일을 만들어 설치·실행 → 트레이 아이콘 4상태, 실제 Claude Code 세션(설치된 hook)으로 기다림 → OS 알림 → 클릭 → 창, 항상 위, 창 숨김 시 CPU(작업 관리자 수치), 단일 인스턴스, 포트 충돌 시 오류 상태, 브라우저로 4280을 열면 사무실이 안 보임(토큰 없음), 125%/150% 배율 스크린숏.
- 보안 점검: fuses 실제 적용(저장소에 설치된 `@electron/fuses`의 읽기 API로 빌드 결과 확인 — `npx`로 내려받지 않음), CSP, 외부 요청 없음.

## 7. 빌더에게 맡기는 것
- electron-vite·electron-builder 설정 세부, 설치 파일 이름·아이콘 크기 세트, 트레이 아이콘 픽셀 그림.
- CSP 정확한 문자열(위 원칙 안에서).
- 알림·트레이 로직의 모듈 나눔(순수 함수 + Electron 접착 코드).
- 창 기본 위치 계산 세부.
