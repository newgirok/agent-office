# 테스트 전략

## 도구와 실행

- **Vitest** — 패키지(`apps/web`·`apps/server`·`apps/desktop`·`packages/shared`·`hooks`)마다 `vitest run`. `pnpm test`는 `turbo run test`로 모든 패키지를 돈다.
- 따로 둔 vitest 설정 파일은 없다 — 기본 환경은 node이고, DOM이 필요한 파일만 첫 줄에 `// @vitest-environment jsdom`을 쓴다.
- `scripts/kill-tree.test.mjs`(개발 실행의 Windows 프로세스 트리 종료 명령)는 워크스페이스 패키지 밖이라 `turbo run test`가 돌리지 않는다 — `pnpm exec vitest run scripts/kill-tree.test.mjs`로 직접 돌린다.
- **push 전 검사**(`.githooks/pre-push`, `pnpm install`의 `prepare`가 `core.hooksPath`를 맞춤) — `pnpm format:check` → `pnpm turbo run typecheck lint test build`. 텔레메트리는 `TURBO_TELEMETRY_DISABLED=1`·`DO_NOT_TRACK=1`로 끈다(S7).
- **CI**(`.github/workflows/ci.yml`) — main push 때 Linux·Node 24 하나만. 손으로 실행(`workflow_dispatch`)하면 Linux Node 24·26 + Windows Node 24 전체 조합. 단계는 push 전 검사와 같다(`pnpm install --frozen-lockfile` → `format:check` → `turbo run typecheck lint test build`).

## 무엇을 테스트하나

### 이벤트 계약 · 정규화 (`packages/shared`, 단위)
- `config.test.ts` — `readPorts`: 기본 포트(4280·4281), 환경 변수(`AGENT_OFFICE_SERVER_PORT`·`AGENT_OFFICE_WEB_PORT`)로 덮기, 빈 값은 없는 것으로, 잘못된 값 거절, `HOST` 같은 관계없는 변수 무시, 호스트는 루프백 고정
- `hook-input.test.ts` — 이벤트 종류별 최소 입력 통과, 허용한 `tool_input` 키만 남기고 `tool_response`·`prompt`·`message`·`last_assistant_message`는 버림, `session_id`·`agent_id`는 `HOOK_ID_MAX`자까지만 받음
- `classify.test.ts` — 도구 → 활동 분류
- `summarize.test.ts` — 도구별 말풍선 요약. Bash·PowerShell은 `description` 첫 줄, description이 비었거나 공백·빈 첫 줄·서식 문자·기본 무시 문자(U+3164 등)·제어 문자뿐이면 명령 첫 줄. WebFetch는 호스트, MCP는 `서버 · 도구`

### 비밀값 가리기 (`apps/server` `redact.test.ts`, 단위) — **가장 촘촘히**
- 보안 S4의 패턴마다 가려지는가, **규칙마다** "가리면 안 되는 예"(placeholder, 단독 `-p`, `--password-file`, 값 없는 `Cookie:`, `ssh -p 2222` 같은 포트 플래그 등)가 그대로 남는가
- 대입 값의 따옴표·`$(…)`·백틱 뒤 꼬리, 따옴표로 감싼 `-p<값>`, 줄 맨 앞 `-p<값>`(같은 줄에 mysql·mariadb·sshpass가 있을 때만)도 새지 않는가. 가린 뒤 자르기(`redactAndTruncate`)는 대리 쌍을 가르지 않는다
- 정규식은 닫는 글자(따옴표·`)`·`}`)를 **필수로 요구하지 않는다** — 닫는 글자가 한 번도 안 나오는 적대적 입력에서 재앙적 백트래킹이 나는 자리라, 그런 입력을 테스트에 넣어 고정한다
- **적대적 입력 성능** — 새 규칙마다 약 20만 자 적대적 입력을 더한다. 판정 상한은 `max(100ms, 같은 입력의 선형 기준 작업 시간 × 50)`이고 **3회 재서 최소값**으로 본다(기준 작업도 같은 회차에 번갈아 잰다). 부하 중의 정상적인 느려짐은 통과하고, 재앙적 백트래킹(수 초 단위)만 잡는다. 이 판정은 push 전 검사의 동시 부하에서도 지켜야 한다

### 서버 (`apps/server`, 단위·통합)
- `server.test.ts` — `startServer`가 `127.0.0.1`에만 묶이고 `HOST` 환경 변수를 무시, 포트가 쓰이면 실패, 열린 WS·응답 없는 클라이언트가 있어도 `close()`가 끝남, `subscribe`(등록 즉시 한 번·그 뒤 바뀐 전체 목록)
- `guards.test.ts` — 허용 Origin 목록(목록의 포트·127.0.0.1·localhost만), Host 검사(S2)
- `app.test.ts`(`POST /events`) — Origin이 붙었거나(S3) Host·content-type·토큰이 틀리거나 1MiB를 넘거나 계약에 안 맞으면 204·중계 없음·버린 이유를 셈. 정확히 1MiB는 받음
- `app-read-token.test.ts`·`read-token.test.ts`·`ws.test.ts` — `/ws` 읽기 토큰(맞음·틀림·없음·빈 값, Origin·Host 검사가 먼저), 연결하면 첫 메시지가 snapshot, POST한 이벤트가 500ms 안에 upsert로 도착
- `app-static.test.ts`·`server-static.test.ts` — 정적 화면 서빙(보안 헤더, 콜론·절대 경로 404, `/events`와 안 겹침)
- `token.test.ts`(hook 토큰 파일 읽기), `drop-counter.test.ts`(버린 수 로그 줄), `git-branch.test.ts`·`project-name.test.ts`(worktree·하위 폴더에서도 저장소 이름·브랜치)
- `state.test.ts` — 상태 규칙 표(이벤트 → 상태·활동·말풍선), 순서 뒤바뀜(Post가 Pre보다 먼저 옴), 끝난 도구 기억과 sweep, `SessionEnd`는 그 세션 기억만 지움
- `state-permission.test.ts` — 승인 기다림 가드: 다른 이름 도구의 Post는 기다림을 안 지우고 같은 이름 Post만 지움, 이름 없는 가드(Notification 승인 계열)는 아무 Post나 풂, 여러 번 sweep해도 기다림 중인 가드가 남음, `Stop`·`UserPromptSubmit`·`SessionEnd` 뒤에는 새지 않음, 행 없는 `SubagentStop` 처리

### hook 스크립트 (`hooks/agent-office-hook.test.ts`, 통합)
- 서버가 꺼졌거나·응답 안 하거나·토큰 파일이 없거나·설정이 이상하거나·입력이 1MiB를 넘어도: 시간 안에 끝나고, 종료 코드 0, stdout·stderr 비어 있음
- 셸 특수문자·한글·이모지가 든 입력을 바이트 그대로 `POST /events`로 보냄(실행되는 것 없음). 리다이렉트를 따라가지 않고, `HTTP_PROXY` 등 프록시를 타지 않음
- 표준 입력을 끝내지 않아도 워치독이 끝냄 — 하한 1400ms(벽시계), 상한 **워치독 1500 + 여유 1300 = 2800ms**(기준선 보정 뒤). 지키는 성질은 "유한한 시간 안에 끝난다"이고, 워치독이 없으면 기본 시간 제한 5000ms에 걸려 실패한다
- 여유가 넉넉해 워치독 값이 슬쩍 커지는 것은 못 잡으므로, `agent-office-hook-limits.test.ts`가 소스 원문의 `WATCHDOG_MS = 1500`·`REQUEST_TIMEOUT_MS = 700` 선언을 직접 확인한다

### 설치·제거기 (`hooks/install.test.ts`, 통합)
- 설치(12개 이벤트에 핸들러 하나씩, 다른 hook 보존, 중복 없음, 경로 대소문자 차이 같은 것으로 봄), 확인 거절·EOF는 취소, 확인 중 `settings.json`이 바뀌면 안 씀, 파싱 실패면 파일 그대로, BOM, 제거 뒤 원래 설정과 같음
- `--purge`: 드라이브 루트·홈·설정 폴더·cwd(8.3 짧은 이름 포함)는 거절, 남의 파일은 남김, 표시 파일이 없는 폴더는 안 지움
- 자식 프로세스로 실제 디스크 I/O를 해 이 파일만 `vi.setConfig({ testTimeout: 20000 })`

### 데스크톱 (`apps/desktop`, 단위)
- Electron을 부르지 않는 **순수 모듈만** 테스트한다:
  - `window-state.test.ts`·`window-state-title-bar.test.ts` — 기본 창 CSS 960×608(사무실 576 + 띠 32), 최소 480×320, 저장값이 어느 모니터에도 안 보이면 기본 위치, 저장 형식(`titleBar`·`version` 2), 이전 판 저장값 변환, 모양이 틀리면 버림
  - `window-scale-seam.test.ts` — 이음새: 작업 영역 100%~250% 배율에서 기본 창의 사무실 영역은 web `isSmallOffice`에 안 걸리고 최소 창은 걸림(web 코드는 테스트에서만 import)
  - `window.test.ts`(테두리 없는 창·제목 띠 오버레이 값), `settings.test.ts`, `login-item.test.ts`(OS 로그인 항목과 저장값 맞추기), `notify-decider.test.ts`(기다림 시작만, 종류별 쿨다운 15초, 첫 스냅샷 제외, 묶기), `notification-store.test.ts`(알림을 닫힐 때까지 붙잡기), `tray-state.test.ts`(우선순위 오류>기다림>일함>없음), `tray-icons.test.ts`(픽셀 배열→RGBA), `app-security.test.ts`(앱 주소 판별·원격 디버깅 스위치 감지), `json-file.test.ts`
  - `server-host.test.ts` — 앱이 띄우는 서버: 포트 충돌은 `port-in-use`, 오류 원문을 안 넣음, `/ws` 읽기 토큰, 정적 화면, hook 토큰 파일 위치
- Electron 접착 코드(`index.ts`·`tray.ts`·`notifier.ts`·`settings-file.ts`, `window.ts`의 창 만들기 — 창 모양 상수만 `window.test.ts`가 본다)는 단위 테스트가 없다 — 판단은 순수 모듈에 두고, 접착은 설치판 수동 확인으로 본다.

### 화면 (`apps/web`)
- **설정** — `vite.config.test.ts`: `dev`·`preview`가 `127.0.0.1:4281`에 `strictPort`로 들음, `/ws`만 정확히 서버로 프록시하고 읽기 토큰을 바꿔 끼움, `office-3d` 에셋은 `data:` URL로 안 넣음
- **연결·스토어** — `office-store.test.ts`(snapshot·upsert·remove, 재연결 지연, 구독 해제 뒤 닫기), `screen-message-guard.test.ts`(틀린 메시지 버림), `ws-url.test.ts`, `office-summary.test.ts`(기다림·막힘 수, 창 제목), `app.test.tsx`(앱 모드·브라우저 모드, `?demo`는 개발 빌드에서만), `demo-store.test.ts`(`?demo=cycle` 14가지 순환, 기본 간격 8000ms)
- **순수 모듈** — `pose-for`, 아이콘 그림(`icon-art.test.ts` — 머리 위 6종·역할 8종), 경로 찾기(`path`·`office-paths`), 감독(`director*.test.ts` — 최소 표시 600ms·`waiting` 즉시·걷는 중 목적지 바꾸기·등장·퇴장·안내 장면·아이콘 튐·리드·쉼), 팀 배정(`team-key`·`zone-seating`·`team-seating`·`team-seating-swap` — 같은 입력을 섞거나 100번 넣어도 결과 그대로), `zone-slots`, `role`·`lead-label`, `rest`(10분 판정), `team-colors`, `failure-text`, `desk-screens`, `character-look`, `agent-history`·`agent-history-waiting`(기록 모으기), `relative-time`, `middle-ellipsis`(ZWJ 이모지 묶음을 안 가름)
- **배치** — `office-layout`(자리·명판 좌표), `office-desks`(리드 책상, 앞 칸막이 가운데 = 책상 묶음 가운데, 길이 책상에서 몸 반폭 이상 — 사각형 도우미 `prop-rect-kit.ts`), `office-props`(발자국이 방 안, 막는 가구가 길·문·칸을 안 막음, 세로 통로 여유, 북쪽 벽 조각), `retro-layout`(칸막이 둘레·구역마다 앞 칸막이, 틈마다 길 간선, 문에서 모든 자리·칸에 닿음 — BFS)
- **재생 테스트**(`replay-kit.ts` + `replay.test.ts`·`replay-teams.test.ts`) — 가짜 소켓으로 시각을 단 `ScreenMessage` 열(질문→Esc→끝남, 빠른 연속 읽기, 검색→고치기, 서브에이전트 부르기, 걷는 중 기다림, 여러 세션·프로젝트가 섞여 서브가 먼저 오는 경우)을 흘리고, 스토어 변경마다 감독에 넘기며 가짜 시계로 tick해 캐릭터 상태·말풍선·팀 자리를 본다. 렌더러 없이 스토어 + 감독만으로 돈다
- **데모 검사** — `demo-all.test.ts`(`?demo=all`에 waiting·done·failed와 일하는 중 활동이 모두 있음), `demo-teams.test.ts`(`?demo=all`·`?demo=cycle`의 팀 장면 — 구역 넷·숨은 팀·`+N`·`+N팀`·소파 쉬기 — 를 가짜 시계로 고정)
- **투영·맞춤**(three 없는 순수 함수) — `view-fit.test.ts`(방 상자·말풍선 위끝·이름표 아래끝이 화면 안, 가장 큰 확대, `isSmallOffice`, 극단 크기에서 NaN 없음), `view-fit-safe.test.ts`(jsdom **실제 오버레이**로 모든 자리에 기다림 말풍선을 놓고 앱 창 크기마다 잘리지 않음, `OVERLAY_REACH`가 오버레이 값과 같음), `overlay-points`·`overlay-3d`(정수 CSS px), `camera-rig.test.ts`(three 카메라 투영이 `fit.project`와 1e-6 안에서 같음), `pixel-budget.test.ts`
- **three 객체**(jsdom·node에서 **WebGL 없이**) — `room`(건물 바닥이 카메라 절두체 바닥 투영을 덮음, 벽, 투명 재질 없음, 빛), `retro-desks`·`retro-build`(코드 도형 가구 조각, 모두 InstancedMesh라 책상·칸막이 수와 무관한 Mesh 수, 칸막이 띠 = 팀 색), `monitor-screens`, `furniture`(인스턴싱·다시 칠하기·없는 모델 건너뛰기), `character-view`·`character-pool`, `role-hats`·`character-view-hats`(역할 → 모자, 같은 모자는 InstancedMesh 하나, 모자 색은 팀 색·상태색에서 ΔE 12 이상, 클립 내내 뼈 → 모자 상대 행렬 일정), `clip-table`, `look`, `asset-loader`(실패한 파일만 빠짐), `frame-loop`(가짜 rAF로 30fps). `WebGLRenderer`는 테스트하지 않고 스크린숏으로 본다
- **팀 명판** — `sign-boards-place.test.ts`(명판이 앞 칸막이 앞면·윗단 바로 아래, 960×608 앱에서 대문자 높이 투영 ≥ 7 CSS px, 카드 면에서 카메라 쪽으로 쏜 `Raycaster`가 렌더러와 같은 가구에 안 닿음, 카드가 자리 이름표와 10% 넘게 안 겹침), `sign-boards.test.ts`(보임·다시 그리기, dispose가 텍스처 9개를 놓음 — 도우미 `sign-boards-test-kit.ts`), `sign-face.test.ts`(**가짜 2D 컨텍스트** — 호출 기록, 글 폭 = 글자 수 × 50 — 로 라틴만 대문자·가운데 줄임·HTML 같은 이름도 글자 그대로(S5)), `sign-fonts-ready.test.ts`(글꼴 준비 뒤 한 번 그림)
- **장면 깔개 검사**(`office-props.test.ts`) — 렌더러가 쓰는 `buildRoom`·`buildRetroFurniture`로 실제 장면 메시를 만들어, 이름에 `rug`가 없고 팀 강조색을 쓰는 메시는 칸막이 윗단 띠뿐인지 본다. Kenney GLB 깔개는 비동기 로드라 `rug-rectangle` 2개 검사가 맡는다
- **오버레이**(이름표·말풍선 DOM) — `overlay*.test.ts`: 말풍선 글은 `textContent`로만, 이름표가 `button`·`data-agent-key`·`aria-label`, 상태·팀 클래스, 정렬·꼬리, 이름표 맞춤(44 논리 px 칸, 넓은 글자 대체, 같은 구역 `리드 N` 묶음, 같은 틱 두 번에 DOM 쓰기 0 — `MutationObserver`), 말풍선이 이웃 이름표 피하기(`bubble-layout`·`bubble-layout-labels`), 글꼴 로드 뒤 다시 재기(`overlay-font-load` — 가짜 `OffscreenCanvas`·`document.fonts`), `text-measure`. 공통 도우미 `overlay-label-test-kit.ts`
- **장면·기록 창**(jsdom 통합) — `office-scene*.test.ts`(이름표·몸 누르기, 팀 보드·숨은 팀 알림, `ResizeObserver`·배율 변화로 다시 맞춤 — 도우미 `office-scene-test-kit.ts`), `character-pick.test.ts`(몸 판정, 겹치면 화면 앞), `history-panel*.test.tsx`(최신이 위, HTML 모양 글도 `img` 안 생김(S5), Esc·×·창 밖 누르기로 닫힘, 좁은 칸 머리 줄임), `history-placement.test.ts`, `office-view*.test.tsx`(실제 `OfficeView` 위에서 기록 창 click·끌기·최소 창·포커스 복귀, 창 제목 칩), `app-title-bar*.test.tsx`(앱 모드 제목 띠, 아이콘은 트레이 'none' 그림 그대로), `event-list.test.tsx`(세션별 묶음, 말풍선 글은 텍스트로만 — 에러 경계 테스트 안에서만 `console.error`를 막음)
- **CSS 이음새** — Node `fs`로 CSS 글을 읽어 TS 상수와 같은지 본다: `overlay-css.test.ts`(팀 띠 색 = `TEAM_COLORS`, 테두리·패딩·줄 높이 = 크기 재기 상수, 글꼴 = `OVERLAY_FONT_FAMILY`), `app-title-bar-css.test.ts`(제목 띠 Segoe 글꼴, 칩 컨테이너 쿼리 단계 — 기다림 칩은 안 숨음), `history-panel-css.test.ts`, `office-view-css.test.ts`(비네트). 렌더링 없이 값만 묶어 CSS만 바꾸고 폭 재기가 어긋나는 것을 막는다
- **에셋·글꼴 파일**(Node `fs`) — `lib/render3d/asset-files.test.ts`(GLB 헤더·JSON 청크만: 폴더 합계 5 MB 이하, 박힌 이미지·`data:`·`http` URI 없음, Draco·Meshopt·Basis 압축 없음, 클립 표의 클립이 실제로 있음, 하위 폴더마다 동봉 라이선스, manifest와 폴더가 맞음 — 안 읽는 파일은 `KEPT_UNUSED` 목록만 허용, 외형 8가지 이상), `assets/fonts/asset-files.test.ts`(WOFF2 둘·`OFL.txt`, 매직 번호, 크기·SHA-256이 공식 값과 같음, 합계 1.5 MB 이하), `styles/fonts.test.ts`(`@font-face` 400·600, 제목 띠 CSS 하나만 빼고 모든 `*.module.css` 글꼴이 같음)

## 실제 경로를 건드리지 않는 안전장치

- `install.test.ts`의 `runCli`(install.mjs·uninstall.mjs를 자식 프로세스로 실행)는 `AGENT_OFFICE_CLAUDE_SETTINGS`·`AGENT_OFFICE_HOME`을 둘 다 받지 않으면 **던진다** — 실제 `~/.claude/settings.json`·`~/.agent-office/`를 건드리는 테스트를 막는다
- `--purge` 대상 검사(`canPurgeHome`)는 실제 홈 폴더가 아니라, 자식 프로세스의 `HOME`·`USERPROFILE`을 임시 폴더로 바꿔서만 확인한다
- hook 테스트는 `AGENT_OFFICE_HOME`을 임시 폴더로 주고, 서버는 `127.0.0.1`의 임시 포트로 띄운다

## 시간 관련 테스트의 판정

- hook 시간 테스트는 고정 ms가 아니라, hook을 띄우기 직전에 Node를 한 번 더 띄워 잰 **기동 기준선**을 뺀 값으로 판정한다 — 동시 부하로 기계가 통째로 느려져도 hook 자체가 느려진 것만 잡는다. 환경에 따라 흔들릴 수 있어 `{ retry: 2 }`를 둔다
- 비밀값 가리기 성능은 위의 `max(100ms, 선형 기준 × 50)`·3회 최소값
- 감독의 최소 표시 시간·걷기 속도 같은 단언은 가짜 시계로 잰다. 그래도 노트북 성능 제한(배터리 낮음·CPU 스로틀링) 상태에서 흔들리면 충전·부하 없는 상태에서 다시 확인한다
- Windows + Node 24.15.0에서 vitest 워커가 드물게 `0xC0000409`(종료 코드 3221226505)로 비정상 종료하는 일이 있다(libuv의 Windows TCP 문제로 보임, 저장소 코드로는 못 고침). server 패키지 워커가 이것으로 죽으면 다시 돌린다

## 손으로 하는 확인

- **화면 확인(절차 A)** — 개발 서버에서 playwright-cli로 앱 모드를 흉내 낸 새 context(`window.agentOffice` 주입)를 열어 960×608·480×320·1920×1009·1920×420을 찍는다. 실제 OS 배율은 설치판 창에서만 본다. 스크린숏은 리뷰 리포트에 붙이고 impeccable로 디자인을 점검한다
- **데모 스크린숏** — `?demo=cycle`로 (상태, 활동) 조합을 하나씩 바꿔 가며, 이전 틱과 바뀐 상태를 감지한 순간을 찍는다(고정 대기가 아니라 상태 변화 감지라 타이밍에 덜 흔들림)
- **CSP 확인(절차 B)** — 렌더러·에셋을 건드리면: `web build` → `web preview`(4281), playwright-cli `run-code`로 모든 응답에 앱 CSP 헤더(`apps/desktop/src/main/app-security.ts`의 `CSP`)를 붙이고 `securitypolicyviolation`·요청 URL을 5초 모아 **위반 0**, `/ws` 말고 실패한 요청 0, 모든 요청이 `http://127.0.0.1:4281/`(바깥 요청 0)
- **headless 상대 성능 비교** — 두 빌드(비교할 커밋은 따로 worktree + `pnpm install --offline`)를 각각 개발 서버로 띄우고(`?demo=all`이 프로덕션 번들에 없어서), 이미 받아 둔 headless Chromium을 `executablePath`로 `deviceScaleFactor`를 사용자 배율로 맞춰 연다. `?demo=all` → 10초 안정 → CDP `SystemInfo.getProcessInfo`로 `cpuTime` 합을 30초 간격으로 두 번 재 차이를 본다. 크기(960×608·1920×1009)마다 두 빌드를 번갈아 3회씩 직렬로 돌려 평균을 비교한다(+20% 이내). 소프트웨어 GL·개발 모드라 같은 조건 비율로만 읽는다. 그리기 호출은 WebGL `draw*`를 감싸 프레임마다 센다
- **설치판** — 트레이·알림·창 같은 Electron 접착 코드, 실제 OS 배율, 설치된 hook으로 여러 worktree·폴더에서 `claude -p`로 끝나는 짧은 세션을 돌려 구역 묶음·서브에이전트 이름표 확인. CPU·GPU는 기본 창·최대화·최소화를 30초씩 `Get-Counter`로 잰다(창이 가려지지 않은 상태로). 승인 대기 장면은 실제로 멈춰 세우기 어려워 단위·데모 테스트로 대신하고 설치판에서는 눈으로 뜨는지만 본다

## 테스트 데이터

- 녹화 이벤트는 손으로 만들거나, 실제 세션에서 받아 **가리기를 거친 뒤** 저장소에 넣는다. 실제 경로·명령 원문을 그대로 넣지 않는다.
