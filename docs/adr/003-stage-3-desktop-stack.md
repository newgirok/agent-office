# ADR 003: 3단계 데스크톱 스택 — Electron 45·electron-vite·electron-builder·@electron/fuses

**상태:** Accepted (2026-11-14 사용자 승인)

## 결정

- **앱 뼈대**: Electron **45.x**(실제 설치 45.3.1, Node 24.22·Chromium 156) + **electron-vite**(main·preload·renderer를 Vite로 개발·번들) + **electron-builder**(Windows NSIS 설치 파일). `@electron/fuses`로 패키징 뒤 보안 플래그를 굽는다. 새 devDependency 4개뿐(`electron`·`electron-vite`·`electron-builder`·`@electron/fuses`), 런타임 의존성 추가 없음.
- **렌더러는 따로 만들지 않는다**: `apps/web`의 빌드 결과(`dist`)를 앱 안 서버가 그대로 서빙하고, 창은 `http://127.0.0.1:4280/`을 연다 — `file://`(Electron 공식 비권장)·커스텀 프로토콜(`app://`, 서버 없는 앱을 전제라 우리 구조엔 고칠 곳만 늘림) 대신, 지금의 Origin·Host 검사([보안 S1·S2](../security/local-data.md))를 그대로 다시 쓴다.
- **서버는 워크스페이스 패키지로 재사용**: `@agent-office/server`가 `startServer`(exports `.`)·hook 쓰기 토큰(`./token`)·읽기 토큰(`./read-token`)을 내보내고, main 프로세스가 그대로 import해 한 프로세스 안에서 띄운다([백엔드 규칙](../backend/conventions.md)).
- **`/ws` 읽기 토큰은 preload의 `sendSync`로 전달**: main이 실행마다 32바이트 난수를 메모리에만 두고, preload는 `window.agentOffice.readToken()` 함수 하나만 `contextBridge`로 노출한다([프론트엔드 규칙](../frontend/conventions.md#앱-모드데스크톱--3단계)). main은 IPC를 보낸 프레임이 앱 주소의 최상위 프레임일 때만 값을 준다 — 시작 인자(`additionalArguments`)로는 넘기지 않는다(프로세스 명령줄은 다른 프로그램이 읽을 수 있다).
- **pnpm 모노레포와 맞춤**: main·preload는 각각 한 파일로 번들해(Hono·ws·서버 코드 포함) 설치 파일에 `node_modules`를 넣지 않는다. Electron Forge는 pnpm `node-linker=hoisted`를 모노레포 전체에 강제해 차선으로 보고 쓰지 않는다.
- 서명·자동 업데이트는 두지 않는다(개인·로컬 앱, `publish: null` — 없으면 설치 파일을 만들 때 업데이트 정보를 받으려다 실패한다).

## 배경

[로드맵 3단계](../roadmap.md) — 터미널 없이 트레이에 상주하는 앱으로 만들려면 Electron 생태계 안에서 패키징·개발 서버·보안 기본값을 정해야 한다. 자세한 조사는 [설계 문서](../superpowers/specs/2026-11-14-stage-3-desktop-design.md) §3.1·§3.3·§3.4.

## 근거 (조사)

설치 파일 도구 비교(2026-11-14 조사, npm 주간 다운로드·GitHub 스타): **electron-builder** 주간 약 600만·★1.4만(사실상 표준). Electron Forge는 Squirrel.Windows 경유라 pnpm 호이스팅을 강제해 이 저장소 구조와 맞지 않았다.
Electron 버전은 저장소 Node 24와 같은 계열을 유지하려고 Node 24.22를 포함한 45.x를 골랐다([releases](https://releases.electronjs.org/)).
창이 화면을 불러오는 방식은 Electron 공식 보안 체크리스트가 `file://`을 비권장하고, 커스텀 프로토콜은 서버 없는 앱을 전제해 우리 구조(서버가 이미 있음)에는 고칠 곳만 늘린다 — 그래서 "서버가 화면도 서빙"을 골랐다.
읽기 토큰 전달은 OWASP가 `Sec-WebSocket-Protocol`에 토큰을 싣지 말라 권고하고 브라우저 WebSocket이 헤더를 못 붙여, 쿼리 문자열 + `contextBridge` 함수 조합을 골랐다(서버가 요청 URL을 기록하지 않아 쿼리가 샐 길이 없음).

## 결과

- 설계와 실제 구현이 다른 곳들을 구현 기준으로 둔다(설계 문서에 "구현 반영"으로 표시):
  - `userData` 폴더 이름은 설계가 가리킨 "앱 ID"가 아니라 **productName**(`%APPDATA%\agent-office`)이다 — 제거 프로그램이 지우는 폴더와 일치시킨 쪽.
  - 창 상태 저장·복원은 창 전체(`getBounds`)가 아니라 **내용 영역**(`getContentBounds`/`setContentBounds`) 기준이다 — 분수 배율(125%·150%)에서 테두리 없는 창은 `getBounds`가 준 값보다 1~2px 크게 만들어져, 창 전체 기준으로 저장하면 열 때마다 창이 조금씩 커지는 문제가 있었다.
  - CSP는 설계 문자열보다 `base-uri 'none'; form-action 'none'`을 더 엄격하게 더했다(화면이 둘 다 안 씀). `GrantFileProtocolExtraPrivileges` fuse도 끈다(앱이 `file://`을 쓰지 않음).
  - 알림 본문은 이벤트 글(이름표·말풍선)을 담지 않는다 — Windows 알림 센터가 알림 내용을 디스크(알림 기록)에 남겨 [보안 S6](../security/local-data.md#s6-저장)을 OS가 대신 어기게 되므로, 고정 문구 + 기다리는 수만 담는다.
  - 트레이 아이콘은 16·32px 두 크기만 그렸다(설계가 적었던 20·24px은 안 그림).
- 패키징 때(개발자 PC에서 `dist`를 돌릴 때)만 바깥 통신이 있다 — electron-builder가 GitHub에서 7zip-win-x64·NSIS 빌드 도구를 받는다(빌드 도구, 앱 실행과 무관, [보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기) 밖). Squirrel.Windows용 `electron-winstaller`(쓰지 않음)의 설치 스크립트는 `pnpm-workspace.yaml`의 `permissions`로 끈다.
- 실제 확인(설치판, 2026-11-14): 포트 충돌 시 트레이 "오류" 상태(조용히 죽지 않음), 토큰 없는 `/ws` 403, 60초 바깥(루프백 아닌) 연결 0, 단일 인스턴스, 창 보이는 채 CPU 20초에 1.55초(0.97%). 트레이 모양·125%/150% 배율 실물·창 숨김 시 CPU는 이 환경의 화면 캡처 권한이 막혀 사용자 눈 확인으로 넘겼다.
