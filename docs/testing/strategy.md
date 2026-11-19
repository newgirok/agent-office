# 테스트 전략

## 단계별 완료 기준

| 단계 | 완료 기준 | 검증 방법 | 상태 |
|---|---|---|---|
| 0. 골격 | 빈 앱으로 `dev`·`typecheck`·`lint`·`test`가 돈다, CI 통과 | CI | **완료** — CI는 GitHub Actions 계정 예산 때문에 로컬 확인(Windows·Node 24)으로 대신(Linux·Node 26 미확인) |
| 1. 이벤트 받기 | 실제 세션 이벤트가 500ms 안에 화면 글 목록에 뜬다, 서버가 꺼져도 Claude Code가 평소대로 돈다 | 서버 통합 테스트 + hook 스크립트 테스트 + 실제 세션 수동 확인 + `security` 점검(S1~S5·S8) | **완료** — 실제 세션 지연 5~26ms, 서버 꺼짐 때 hook 170~200ms·종료 0·출력 없음([로드맵](../roadmap.md)) |
| 2. 사무실 | PRD 상태·활동 → 행동 표의 모든 행이 보인다 | 화면 재생 테스트 + playwright-cli 스크린숏 | **완료** — `?demo=cycle`로 설계 §5.1 표 14가지를 상태 변화 감지 방식으로 찍은 스크린숏 + 실제 세션 스크린숏, 전력 측정(보일 때 17.7ms/s·가렸을 때 0.8ms/s) |
| 3. 데스크톱 앱 | 트레이에서 켜고 끌 수 있다, 트레이 아이콘·알림이 상태를 따라간다 | 순수 모듈 단위 테스트 + 설치판 수동 확인 | **완료**(2026-11-14) — [로드맵](../roadmap.md) 참고 |
| 4. 여럿 | 세션 2개 + 서브에이전트가 맞게 나뉜다 | 팀 배정 순수 모듈 단위 테스트 + 감독·재생 테스트(여러 세션 기록) + 데모 테스트 + 설치판 실제 worktree 세션 수동 확인 | **완료**(2026-11-15) — [로드맵](../roadmap.md) 참고 |
| 5. 3D 사무실 | 데모가 3D로 4단계와 같은 장면, 실제 세션이 맞게 나뉨, 기본 창에서 이름표·말풍선이 보이고 최대화해도 꽉 참, CPU·GPU 측정, 바깥 요청 0 | 투영·맞춤·그리기 순수 함수 단위 테스트 + three 객체 테스트(WebGL 없이) + CSS 이음새 테스트 + CSP 확인(절차 B) + 데모 스크린숏 + 설치판 실제 세션·측정 + impeccable 재점검 | **완료**(2026-11-16) — [로드맵](../roadmap.md#5단계-측정2026-11-16) 참고 |
| 6. 다듬기 | 사용자 확인 | 기록 모으기·창 자리·몸 판정 단위 테스트 + 기록 창·`OfficeView` 통합 테스트(jsdom) + CSS 이음새 테스트 + 가리기 누수 테스트 + 개발 서버 스크린숏 + 설치판 실제 세션·측정 + impeccable 재점검 + 리뷰 리포트·스크린숏으로 사용자 확인 | **완료**(2026-11-17) — [로드맵](../roadmap.md#6단계-측정2026-11-17) 참고 |
| 7. 작은 흠 정리 + 리드 자리 | 사용자 확인 | 상태 기계 테스트(정리 끼운 승인 가드·병렬 도구 Post·행 없는 `SubagentStop`) + 계약 길이 상한 테스트 + 이름표·말풍선·기록 단위 테스트 + 배치·길 테스트 + 개발 실행 합성 이벤트 확인 + 설치판 실제 세션 + headless 상대 성능 비교 + impeccable 재점검 + 리뷰 리포트·스크린숏으로 사용자 확인 | **완료**(2026-11-18) — 설치판 측정은 화면 잠금으로 못 함, [로드맵](../roadmap.md#7단계-측정2026-11-18) 참고 |
| 8. 90년대 사무실 | 사용자 확인 | 버리는 시제품 비교 → 설계 + 바닥 덮기·벽·빛 three 객체 테스트 + 실제 오버레이 잘림 검사 + 코드 도형 가구·칸막이·길 테스트 + 모자 뼈 따라가기·인스턴싱·색 테스트 + 글꼴 파일·CSS·로드 뒤 다시 재기 테스트 + 검정 채움 실루엣 비교 + 개발 서버 스크린숏 + 설치판 교체·바깥 연결 + headless 상대 성능 비교 + impeccable 재점검 + 리뷰 리포트·스크린숏으로 사용자 확인 | **완료**(2026-11-18) — 설치판 CPU·GPU는 안 잼, [로드맵](../roadmap.md#8단계-측정2026-11-18) 참고 |
| 9. 팀 명판 | 사용자 확인 | 버리는 시제품 비교 → 설계 + 명판 자리·대문자 높이 투영·카드 앞 가림 광선·카드와 이름표 겹침 테스트 + 면 그리기·다시 그리기 테스트 + 앞 칸막이 막기·통로·도달 테스트 + 장면 기반 깔개 없음 검사 + 개발 서버 스크린숏 + 설치판 교체·바깥 연결 + headless 상대 성능 비교 + impeccable 점검 + 리뷰 리포트·스크린숏으로 사용자 확인 | **완료**(2026-11-19) — 설치판 CPU·GPU는 안 잼, [로드맵](../roadmap.md#9단계-측정2026-11-19) 참고 |

## 무엇을 테스트하나

### 포트·바인딩 설정 (`packages/shared`·`apps/server`·`apps/web`, 단위) — 0단계
- `packages/shared`의 `readPorts`: 기본 포트(4280·4281)를 쓰는가, 환경 변수(`AGENT_OFFICE_SERVER_PORT`·`AGENT_OFFICE_WEB_PORT`)로 덮이는가, 잘못된 값은 거절하는가, `HOST` 같은 관계없는 환경 변수는 무시하는가
- `apps/server`: `startServer`가 실제 바인딩 주소(`127.0.0.1`)와 포트를 돌려주는가, 포트가 이미 쓰이면 실패하는가
- `apps/web`: Vite `dev`·`preview`가 고정 포트(4281)에 `strictPort`로 듣는가(다른 포트로 안 넘어가는가)

### 이벤트 계약 · 정규화 (`packages/shared`, 단위)
- hook 원본 이벤트 → 화면 이벤트 변환이 PRD 표와 맞는가(도구 종류별 상태, 승인 대기, 서브에이전트 시작/끝)
- 모르는 필드·모르는 이벤트는 버리는가
- 명령 말풍선(6단계, `summarize.test.ts`): Bash·PowerShell은 `description` 첫 줄 그대로, description이 비었거나 공백·빈 첫 줄·서식 문자뿐이면 명령 첫 줄. 생각 중은 말풍선 없음(`state.test.ts`). 7단계: 기본 무시 문자(U+3164 등)·제어 문자뿐인 description도 명령 첫 줄
- 계약 길이 상한(7단계, `hook-input.test.ts`): `session_id`·`agent_id` 128자는 통과, 129자는 버림. `app.test.ts`는 129자 `session_id`가 204·중계 없음·버린 수 `schema: 1`·서버 계속 돎인지 본다

### 비밀값 가리기 (`apps/server`, 단위) — **가장 촘촘히**
- 보안 S4의 패턴마다 가려지는가, **규칙마다** "가리면 안 되는 예"(placeholder, 단독 `-p`, `--password-file`, `Cookie:`처럼 값이 없는 경우 등)가 그대로 남는가
- `tool_response`·`.env` 내용이 화면 이벤트에 남지 않는가
- 정규식은 닫는 글자(따옴표·`)`·`}`)를 **필수로 요구하지 않는다** — 닫는 글자가 한 번도 안 나오는 적대적 입력에서 되짚다 느려지는(재앙적 백트래킹) 자리이므로, 그런 입력을 테스트에 넣어 고정한다
- 적대적 입력(재앙적 백트래킹 유도)의 처리 시간이 상한(**100ms**) 밑인가 — 환경 잡음(GC 등)으로 가끔 튀는 측정이 실패를 만들지 않도록 **3회 재서 최소값으로 판정**한다(재앙적 백트래킹이면 수 초 단위라 어떤 값을 재도 상한을 넘어 검출력은 그대로다). 이 상한은 **전체 검사(`turbo run typecheck lint test build`)가 동시에 CPU를 쓰는 부하 상태에서도** 지켜야 한다 — 단독 실행만 통과하고 부하 중엔 넘기면 push 전 검사가 흔들린다
- 입력 길이를 **두 배로 늘려도 처리 시간이 선형**(두 배 안쪽)인지 확인한다 — 제곱·지수 시간으로 바뀌는 회귀를 길이 하나만으로는 못 잡는다
- 6단계 누수 넷(`redact.test.ts`): 대입 값의 따옴표·`$(…)`·백틱 뒤 꼬리, `|`가 값 끝이 아님, 따옴표로 감싼 `-p<값>`, 줄 맨 앞 `-p<값>`(같은 줄에 mysql·mariadb·sshpass가 있을 때만 — `ssh -p 2222` 같은 포트 플래그는 그대로). 새 갈래마다 적대적 입력 성능 테스트를 붙이고, 줄 맨 앞 규칙은 `\r`·U+2028이 많은 입력에서도 선형인지 본다(처음 구현이 제곱 시간이었다)

### 서버 (`apps/server`, 통합)
- `Origin`·`Host` 검사(S2), `Origin` 붙은 이벤트 요청 거절(S3), 큰 이벤트·형식 틀린 이벤트 버림
- 새로 연결한 화면이 지금 상태를 먼저 받는가
- 이벤트 → 화면 도착 지연(목표 500ms 이하)
- 승인 기다림 상태 기계(7단계, `state-permission.test.ts`): `PermissionRequest(AskUserQuestion)` → 질문 말풍선, 다른 이름 도구의 `PostToolUse`·`PostToolUseFailure`는 기다림을 안 지우고 같은 이름 Post는 지움, 이름 없는 가드(Notification 승인 계열)는 아무 Post나 풂(그대로). 60초 sweep을 여러 번 끼워 +5분 뒤에도 가드가 남는지, `Stop`·`UserPromptSubmit`·`SessionEnd` 뒤 sweep을 지나도 가드가 새지 않는지(다음 다른 이름 `PreToolUse`가 막히지 않음). 행 없는 `SubagentStop`은 `agent_id`가 있으면 기억하고, 없으면(메인) 뒤 `UserPromptSubmit`을 막지 않음. `state.test.ts`: `SessionEnd`는 그 세션의 끝난 도구 기억만 지움(`forgetFinishedToolsForSession`), sweep은 grace가 지나도 기다림 중인 가드를 안 지움

### hook 스크립트 (`hooks/`, 통합)
- 서버가 꺼져 있을 때: 시간 제한 안에 끝나고, 종료 코드 0, stdout 비어 있음
- 입력에 셸 특수문자가 있어도 아무것도 실행되지 않음
- 시간(워치독·시간 제한) 관련 단언은 환경에 따라 흔들릴 수 있어 `it(..., { retry: 2 })`로 한 번 더 재볼 기회를 둔다
- "표준 입력을 끝내지 않아도 워치독이 끝낸다"의 상한은 **워치독 1500 + 여유 1300 = 2800ms**(기준선 보정 뒤) — 지키는 성질은 "유한한 시간 안에 끝난다"이고, 워치독이 없거나 고장 나면 기본 시간 제한 5000ms에 걸려 실패하므로 검출력은 그대로다(하한 1400ms는 벽시계 기준). 대신 워치독이 1500에서 2000~2700ms로 슬쩍 커지는 것은 이 테스트가 못 잡아, 상수 선언 원문(`WATCHDOG_MS = 1500`·`REQUEST_TIMEOUT_MS = 700`)을 직접 읽어 확인하는 `agent-office-hook-limits.test.ts`가 따로 있다(5단계, push 전 검사 부하에서 흔들려 고침)

### 데스크톱 (`apps/desktop`, 단위) — 3단계
- Electron을 부르지 않는 **순수 함수만** 테스트한다: `window-state.ts`(저장값이 어느 모니터에도 안 보이면 기본 위치, 저장값 없을 때 **CSS 960 × (576 + 띠 32)** — 5단계부터 OS 배율과 무관, 최소 CSS 480 × (288 + 32), `titleBar`·`version`(지금 2) 저장 형식, `version`이 없는 이전 판(기기 픽셀 기준으로 저장된 값)이 기본 크기보다 작으면 저장값 없을 때처럼 열고 `alwaysOnTop`만 유지, 그 밖의 `version`은 버림)·`window-scale-seam.test.ts`(이음새 — 작업 영역 100%~250% 배율에서 기본 창의 사무실 영역이 web `isSmallOffice`에 안 걸리고, 최소 창은 걸린다. web 코드는 테스트에서만 import)·`settings.ts`·`login-item.ts`(OS 로그인 항목 값과 저장값 맞추기)·`notify-decider.ts`(기다림 시작만, 쿨다운 15초는 종류별, 첫 스냅샷 제외, 묶기)·`tray-state.ts`(우선순위 오류>기다림>일함>없음)·`tray-icons.ts`(픽셀 배열→RGBA)·`app-security.ts`(앱 주소 판별·원격 디버깅 스위치 감지)·`json-file.ts`.
- Electron 접착 코드(`index.ts`·`window.ts`·`tray.ts`·`notifier.ts`·`settings-file.ts`)는 단위 테스트가 없다 — 판단은 위 순수 모듈에, 접착은 설치판 수동 확인([로드맵](../roadmap.md))으로 본다.
- 서버 `apps/server`: 읽기 토큰(맞음·틀림·없음·순서는 Origin·Host 뒤), 허용 Origin 목록, 정적 서빙(경로 밖 차단·`/events`·`/ws`와 안 겹침), `subscribe`(등록 즉시 한 번·그 뒤 바뀐 전체 목록).

### 시간 관련 테스트의 기준선·배수 판정 — turbo 동시 부하 대응
- hook 시간 테스트(`hooks/agent-office-hook.test.ts`)는 고정 ms 상한이 아니라, hook을 띄우기 직전에 Node를 한 번 더 띄워 잰 **기동 기준선**을 뺀 값으로 판정한다 — turbo 동시 부하로 기계가 통째로 느려져도 hook 자체가 느려진 것만 잡는다.
- 비밀값 가리기 성능 판정(위 "비밀값 가리기")도 고정 100ms 대신 `max(100ms, 같은 입력의 선형 기준 작업 시간 × 50)`로 — 부하 중의 정상적인 느려짐은 통과시키고 재앙적 백트래킹(수 초 단위)만 잡는다.
- Node 24.15.0 + Windows에서 vitest 워커가 드물게(0.1~0.3%) `0xC0000409`로 비정상 종료한다(libuv 1.51의 Windows TCP 버그로 보임 — 순수 `http`+`fetch`로도 재현, Electron 내장 Node 24.22.2에서는 재현 안 됨, 저장소 코드로는 못 고친다). turbo 전체 검사가 이 때문에 가끔 재시도가 필요할 수 있다 — server 패키지 워커가 이것으로 죽으면(종료 코드 3221226505) 다시 돌린다. Node 24.16+로 올리는 것이 후속 과제([로드맵](../roadmap.md)).
- hooks `install.test.ts`는 설치기·제거기를 자식 프로세스로 띄워 실제 디스크 I/O를 해 동시 부하에서 기본 5000ms를 넘긴 적이 있다(`canPurgeHome` 8180ms) — 이 파일만 `vi.setConfig({ testTimeout: 20000 })`(5단계, 동작 코드는 그대로).

### 설치·제거기 (`hooks/`, 통합)
- `runCli`(install.mjs·uninstall.mjs를 자식 프로세스로 실행)는 `AGENT_OFFICE_CLAUDE_SETTINGS`·`AGENT_OFFICE_HOME`을 둘 다 받지 않으면 **던진다** — 실제 `~/.claude/settings.json`·`~/.agent-office/`를 실수로 건드리는 테스트를 막는 안전장치
- `--purge` 대상 검사(`canPurgeHome`)는 실제 홈 폴더·cwd가 아니라 자식 프로세스의 `HOME`·`USERPROFILE`을 임시 폴더로 바꿔서만 확인한다

### 설치판 실제 세션 확인 — 4단계
- 설치된 hook 그대로, 저장소의 다른 worktree·하위 폴더에서 실제 세션을 돌려 같은 구역에 묶이는지, 다른 폴더 세션이 다른 구역인지, 서브에이전트가 역할 이름표로 보이는지 확인한다. 세션은 길게 띄우지 않고 **`claude -p` 로 끝나는 짧은 세션**을 여러 폴더에서 차례로 돌려 hook 이벤트만 받고 끝내는 방식으로 대신한다(대화형으로 오래 띄워 둘 필요 없음).
- 승인 대기(`waiting`) 장면은 bypass 모드에서 실제로 멈춰 세우기 어려워, **단위·데모 테스트로 대신**한다 — 숨은 팀·팀원이 기다릴 때 `!+N`·`!+N팀` 노랑이 뜨는지는 `team-seating.test.ts`·`demo-teams.test.ts`가 보고, 실제 설치판에서는 눈으로 뜨는지만 확인한다.

### 화면 (`apps/web`)
- **단위 테스트** — 아이콘 그림(`icon-art.test.ts` — 머리 위 6종·역할 8종, 역할 아이콘끼리 서로 다름·상태색 없음·머리 위 아이콘과 다름), `pose-for` 표 전부, 책상·구역 칸 배정, 경로 찾기, 캐릭터 감독(`director.ts` — 최소 표시 600ms·`waiting` 즉시·걷는 중 목적지 바꾸기·등장·퇴장·안내 장면), 화면 맞춤(`view-fit`), 말풍선 오버레이(`textContent`로만 들어가는지, 기본 문구, 정렬)
- **팀 배정 순수 모듈 단위 테스트**(4단계) — `team-key.test.ts`(메인·서브를 같은 프로젝트로 묶기, 메인이 늦게 와도 한 번만 옮기기), `zone-seating.test.ts`(머리 자리는 리드만, 숨은 기다림만 자리를 바꾸는 히스테리시스), `team-seating.test.ts`(구역 배정, 같은 입력을 섞거나 100번 넣어도 결과가 그대로 — 이벤트 폭주 방어), `role.test.ts`(`agentType` → 아이콘·글자 표), `rest.test.ts`(10분 벽시계 판정, 쉼 칸 배정). 감독 연결은 `director-teams.test.ts`·`director-rest.test.ts`(밀려난 팀이 그 틱에 안 보이고 문에서 재등장).
- **재생 테스트**(`lib/render/replay-kit.ts` + `replay.test.ts`·`replay-teams.test.ts`) — 가짜 소켓으로 스토어에 시각을 단 `ScreenMessage` 열(질문→Esc→끝남, 빠른 연속 읽기, 검색→고치기, 서브에이전트 부르기, 걷는 중 기다림, 4단계는 여러 세션·프로젝트가 섞여 메인보다 서브가 먼저 오는 경우까지)을 흘리고, 스토어 변경마다 감독에 넘기며 가짜 시계로 tick해 캐릭터 상태·말풍선·팀 자리가 차례대로 맞게 바뀌는지 본다. 렌더러 없이 스토어 + 감독만으로 돈다
- **데모 모드 스크린숏** — 개발 서버에서 `?demo=cycle`로 설계 §5.1 표의 (상태, 활동) 조합을 하나씩 바꿔 가며, 이전 틱과 바뀐 상태를 감지해 그 순간을 playwright-cli로 찍는다(간격 8000ms, 4단계에서 걷기 1.5배·사무실이 넓어져 늘어난 값 — 고정 대기가 아니라 상태 변화 감지라 타이밍에 덜 흔들림) — 2단계 완료 기준("메인 하나로 모두 보인다")의 증거. `demo-teams.test.ts`는 `?demo=all`·`?demo=cycle`의 팀 장면(구역 넷·숨은 팀·`+N`·`+N팀`·소파 쉬기)을 가짜 시계로 고정해 본다.
- **전력** — 데모 페이지를 띄운 브라우저 프로세스의 CPU 시간 증가량을 (a) 보이는 상태 (b) 다른 탭에 가린 상태로 재서 (b)가 (a)보다 확실히 작은지 확인(2단계 12fps — 5단계부터 30fps, `document.hidden`이면 그리기 루프 정지). 5단계부터는 설치판에서 기본 창·최대화·최소화를 30초씩 `Get-Counter`로 재 CPU와 GPU 3D를 함께 본다(창이 다른 창에 가려지지 않은 상태로 — 가리면 0 근처로 떨어져 잘못 잰다)
- **스모크** — Playwright로 화면을 띄워 이벤트 하나를 넣으면 캐릭터가 나타나는지
- **눈으로 확인** — playwright-cli 스크린숏을 리뷰 리포트에 붙이고 impeccable로 디자인 점검
- 말풍선에 `<img src=x onerror=…>`가 들어와도 글자로만 보이는지(S5)
- **5단계(3D)**:
  - 투영·맞춤은 three 없는 순수 함수로 — `view-fit.test.ts`(방 상자 꼭짓점이 모두 화면 안, 가장 큰 확대, 가운데, `SMALL_PX_PER_UNIT`·`isSmallOffice`, 창 크기 극단에서 NaN 없음)·`overlay-points.test.ts`·`overlay-3d.test.ts`(정수 CSS px, 폭 720 경계). `camera-rig.test.ts`는 three 카메라 투영이 `fit.project`와 1e-6 안에서 같은지 본다. `pixel-budget.test.ts`는 기본 창 2·최대화 예산·1 밑으로 안 내려감·NaN에도 유한한 값.
  - three 객체 테스트는 jsdom·node에서 **WebGL 없이** — 가구(`furniture.test.ts` 인스턴싱·합치기·없는 모델 건너뛰기), 캐릭터(`character-view.test.ts` 모델 없으면 캡슐·클립이 없어도 안 던짐, `character-pool.test.ts` 보이는 것만), 클립 표(`clip-table.test.ts`), 외형(`look.test.ts` 같은 key 같은 외형·8가지 이상), 팻말 판(`sign-boards.test.ts`), 에셋 로더(`asset-loader.test.ts` 실패한 파일만 빠지고 reject 안 함), 그리기 루프(`frame-loop.test.ts` 가짜 rAF로 30fps). `WebGLRenderer`는 테스트하지 않고 스크린숏으로 본다.
  - 캔버스 그리기는 **가짜 2D 컨텍스트**(호출을 기록하고 글 폭 = 글자 수 × 50)로 순수 함수 테스트 — `sign-face.test.ts`(가운데 줄임·칩·노랑·HTML 같은 이름도 글자 그대로(S5)·글꼴·면 키).
  - **CSS 값 이음새 테스트** — Node `fs`로 CSS 글을 직접 읽어 TS 상수와 같은지 본다: `overlay-css.test.ts`(팀 띠 색 = `TEAM_COLORS`, 상태 테두리·이름표 패딩·말풍선 줄 높이 = 크기 재기 상수, 글꼴 = `OVERLAY_FONT_FAMILY`, 막힘 칠), `app-title-bar-css.test.ts`(제목 띠 글꼴). 렌더링 없이 값만 묶어 CSS만 바꾸고 폭 재기가 어긋나는 것을 막는다.
  - **에셋 파일 검사**(`asset-files.test.ts`, Node `fs`로 GLB 헤더·JSON 청크만) — 폴더 합계 5 MB 이하, 박힌 이미지·`data:`·`http` URI 없음, Draco·Meshopt·Basis 압축 없음, 클립 표의 클립이 실제로 있음, 하위 폴더마다 동봉 라이선스, manifest와 폴더가 서로 맞음, 외형 8가지 이상.
  - **데모 빠짐 검사**(`demo-all.test.ts`) — `?demo=all`에 waiting·done·failed와 일하는 중 활동이 모두 있는지(4단계 완료 기준을 데모 문구를 바꾸다 조용히 깨지 않게).
  - **CSP 확인(절차 B)** — 렌더러·에셋을 건드리면: `web build` → `web preview`(4281, 빌드된 번들 — 데모는 없지만 렌더러·에셋 로딩은 다 돈다), playwright-cli `run-code`로 모든 응답에 앱 CSP 헤더(`app-security.ts`의 `CSP` 그대로)를 붙이고 `securitypolicyviolation`·요청 URL을 모아 5초 → **위반 0**, `/ws` 말고 실패한 요청 0, 모든 요청이 `http://127.0.0.1:4281/`(바깥 요청 0), 스크린숏.
  - 화면 확인(절차 A)은 앱 모드를 흉내 낸 새 context(`window.agentOffice` 주입, 배율 흉내 없음)로 960×608·480×320·1920×1009·1920×420 네 크기를 찍는다. 실제 OS 배율은 설치판 창에서만 본다.
- **6단계(다듬기)**:
  - 기록 모으기(`agent-history.test.ts`): 빈 말풍선은 줄을 안 만듦, 바로 앞 줄과 같으면 안 더함(A→B→A는 세 줄), 11번째 줄이면 가장 오래된 것이 빠짐, 목록에서 빠진 key는 지움, 막힘은 `failureText`와 같은 글, 안 바뀌면 같은 객체(알림 없음). 상대 시간 경계(`relative-time.test.ts` — 59분 59초·60분·미래 시각).
  - 누르기: 몸 판정(`character-pick.test.ts` — 상자 안·가장자리·빈 바닥·안 보이는 캐릭터·겹치면 화면 앞), 장면 연결(`office-scene.test.ts` — 이름표 버튼·역할 아이콘·몸 좌표·빈 바닥, 선택 클래스 옮기기), 이름표가 `button`·`data-agent-key`·`aria-label`(`overlay.test.ts`).
  - 기록 창(`history-panel.test.tsx`): 최신이 위, 말풍선 글이 HTML 모양이어도 `img`가 안 생김(S5), 기다림·막힘 점, 빈 상태 안내, Esc·×·창 밖 누르기로 닫힘, 창 안 누르기는 안 닫힘. 자리 계산(`history-placement.test.ts`). `office-view-history.test.tsx`는 실제 `OfficeView` + 장면 + 누르기 연결 위에서 — 창 안 click·끌기가 창을 닫거나 다른 캐릭터로 바꾸지 않음(키보드 click은 그대로), 최소 창 480×288에서 잰 크기로 사무실 안, `ResizeObserver`로 커지면 다시 맞춤, 포커스 복귀, 사라진 key가 다시 와도 저절로 안 열림.
  - 리드 이름표: `lead-label.test.ts`·`director-leads.test.ts`(책상 없는·걸어 나가는 리드도 같은 구역 — 실제 감독으로 재현), `overlay-label-fit.test.ts`(44 논리 px 칸, 6글자 묶음 미만이면 `리드 N`), `middle-ellipsis.test.ts`(ZWJ 이모지 묶음을 안 가름).
  - 배치: `office-props.test.ts`(앉으면 동쪽, 책상마다 의자·책상·노트북, 세로 통로에서 막는 발자국·팻말까지 몸 반폭 6px 이상), `zone-rugs.test.ts`(팻말 가운데 = 깔개 가운데), `bubble-layout.test.ts`(최소 간격 4px), 퇴장 중 말풍선 숨김(`overlay-bubbles.test.ts`).
  - CSS 이음새: `app-title-bar-css.test.ts`(칩 컨테이너 쿼리 두 단계, 기다림 칩은 어느 단계에서도 안 숨음), `history-panel-css.test.ts`(창 `max-height`·세로 flex, 몸 스크롤). 에셋 파일 검사는 안 읽는 `computer-screen.glb`·`computer-keyboard.glb`만 manifest 밖에 남는 것을 허용한다(`KEPT_UNUSED`).
- **7단계(작은 흠 정리 + 리드 자리)**:
  - 기록 모으기: `agent-history.test.ts`(같은 글이라도 `updatedAt`이 다르면 두 줄, 같은 snapshot 다시 옴은 한 줄, 실제 순서 재생, `destroy` 뒤 store 이벤트가 기록을 안 바꿈), `agent-history-waiting.test.ts`(질문 창 `PreToolUse`+`PermissionRequest`·승인 창 `PermissionRequest`+`Notification`은 한 줄, 같은 명령 working 두 번은 두 줄, waiting → working → 같은 waiting은 세 줄).
  - 이름표: `overlay-label-zone.test.ts`(같은 구역 하나만 떨어져도 둘 다 `리드 N`, 다른 구역은 그대로, 같은 틱 두 번에 측정 횟수 그대로, 퇴장 중 리드도 묶음, 강제된 이름표의 두 번째 update DOM 쓰기 0 — `MutationObserver`), `overlay-label-fit-overlay.test.ts`(역할 표 밖 이름 44칸), `overlay-label-fit-fallback.test.ts`(넓은 글자 대체 글은 앞 글자 + `…` 하나, `리드 N`은 가운데 줄임), `director-leads.test.ts`(`roleLabelFallback` — 역할 표 밖만 앞 6글자 + `…`, 프레임 `zone`이 퇴장 중 리드에도 채워짐), `overlay-label.test.ts`(같은 프레임 두 번에 `aria-label` 다시 안 씀), `sign-boards.test.ts`(같은 숨은 팀 수면 `+N팀` 판 안 다시 그림). 공통 도우미는 `overlay-label-test-kit.ts`(앱은 import 안 함).
  - 말풍선이 이름표 피하기: `bubble-layout-labels.test.ts`(이웃 이름표를 덮는 ① 대신 ②, 최소 간격 안쪽도 버림, 다 덮으면 일함은 숨김, 억지 기다림은 ①, 주인 이름표는 장애물 아님, 막힘은 이름표 검사만 풀어 보이고 말풍선끼리 규칙은 그대로), `overlay-bubble-labels.test.ts`(overlay에 실제로 이어짐, 숨은 이름표는 장애물 아님, 같은 틱 두 번 같은 자리), `overlay-css.test.ts`(`.label` 줄 높이 14 = `LABEL_LINE_HEIGHT_PX`).
  - 기록 창 머리: `history-panel-head.test.tsx`(좁은 칸 가운데 줄임 + `title`, 줄였으면 전체 글은 `aria-hidden` 밖·줄인 글은 `aria-hidden`, 안 줄였으면 글 하나), `history-panel-css.test.ts`(`.srOnly`는 `display: none`이 아닌 눈에만 숨김). `office-view-hidden.test.tsx`: 기록 창이 열린 채 store가 바뀌어 장면을 다시 만들면 선택 테두리가 돌아옴. `app-title-bar-summary.test.tsx`: 칩 `title`은 짧은 글 쪽에만. 에러 경계 테스트(`event-list.test.tsx`)는 그 테스트 안에서만 `console.error`를 막는다.
  - 배치: `office-layout.test.ts`(쐐기 좌표 표, 구역마다 머리가 가장 서쪽·세로 가운데, 가까운 열 2·먼 열 3·열 안 간격 같음, 팻말 자리), `office-paths.test.ts`(문에서 24자리 모두 도달, 자리는 간선 1개, 남의 간선은 자리에서 6 넘게), `office-desks.test.ts`(리드 책상 모델 조합이 다르고 발자국이 큼, 팻말 가운데 = 책상 묶음 가운데 ±1, 자리로 들어가는 마지막 한 칸 말고는 길이 책상에서 몸 반폭 이상 — 사각형 도우미 `prop-rect-kit.ts`), `office-props.test.ts`(의자·노트북 24, 책상 28), `zone-rugs.test.ts`(깔개 가운데 (55.5, 31), 구역 책상 세로를 덮고 세로 통로는 안 덮음).
  - **headless 상대 성능 비교** — 설치판 측정이 화면 잠금·창 가림으로 막힐 때 대신 쓴다. 두 빌드(이전 단계 커밋은 따로 worktree에 체크아웃 + `pnpm install --offline`)를 각각 개발 서버로 띄운다(`?demo=all`이 프로덕션 번들에 없어서). headless Chromium(이미 받아 둔 바이너리를 `executablePath`로 — 새로 내려받지 않음)을 `deviceScaleFactor`를 사용자 배율로 맞춰 열고, `?demo=all` → 10초 안정 → CDP `SystemInfo.getProcessInfo`로 모든 프로세스 `cpuTime` 합 → 30초 → 다시 합, 그 차이를 잰다. 크기(960×608·1920×1009)마다 두 빌드를 번갈아 3회씩 직렬로 돌려 평균을 비교한다(+20% 이내). 소프트웨어 GL·개발 모드라 절대값이 아니라 같은 조건 비율로만 읽고, 설치판 GPU 차이는 못 본다.
- **8단계(90년대 사무실)**:
  - **시제품 → 설계**: 큰 모습 변경은 먼저 머지하지 않는 시제품 브랜치(`spike/stage-8`, 테스트는 안 고침)로 안을 주소 쿼리 스위치로 바꿔 가며 같은 장면 스크린숏·headless 성능을 나란히 보고, 그 결과로 설계를 정했다 — 조사 1순위(떠 있는 디오라마)를 시제품 비교가 뒤집었고, 성능 원인 후보(사람마다 모자 메시·3D 투명 판)는 설계에서 피했다. 본 구현은 테스트부터 다시 쓴다.
  - 방(`room.test.ts`, WebGL 없이): 건물 바닥이 앱·사무실 크기 8가지와 3840×600에서 실제 three 카메라 절두체 네 모서리의 바닥 투영을 덮음, 방 카펫 `#9b9388`·건물 바닥이 더 어둡고 채도가 같거나 낮음, 벽 두께 > 0·남동 벽이 북서보다 낮음·벽은 방 밖·남쪽 낮은 벽이 바닥 전체 길이·북쪽 벽 문 자리 비움·벽 Mesh 2개, 장면에 투명 재질 없음, 빛(주광 차가운 흰빛·그림자 진하기 < 1·보조광 약함·하늘빛 땅 색 밝음). 비네트는 `office-view-css.test.ts`(전체 덮음·`pointer-events: none`·z-index 없음·가운데 투명).
  - 맞춤: `view-fit.test.ts`(방 상자·말풍선 위끝·이름표 아래끝이 화면 안·세로 가운데, 가장 큰 확대, **7단계 배율보다 큼** 8가지), `view-fit-safe.test.ts`(jsdom **실제 오버레이**로 모든 길 노드·구역·쉼 칸·책상에 기다림 + 느낌표를 놓고 앱 창 4크기의 사무실 영역에서 말풍선 위끝 ≥ 0·이름표·역할 칸 아래끝 ≤ 높이, `OVERLAY_REACH`가 오버레이 값과 같음 — 처음 돌릴 때 7단계부터 있던 480×320 자료실 기다림 말풍선 12px 잘림을 잡음).
  - 가구: `retro-desks.test.ts`(문짝 상판·다리 4·돌출 패널 2·홈·경첩 3·손잡이 구멍, CRT 조각·키보드·본체 자리, 상태 불빛이 뒤 몸통 뒷면 바로 뒤, 팀장 의자 좌판 높이·팔걸이 2·등받이 위끝, 모든 조각이 발자국 안·바닥 위), `retro-build.test.ts`(문짝 상판 InstancedMesh 하나에 28, 모든 조각 InstancedMesh·**책상·칸막이 수와 무관한 Mesh 수**, 칸막이 띠 인스턴스 색 = 팀 색, dispose), `retro-layout.test.ts`(구역마다 북·서 칸막이, 틈마다 길 간선·몸 폭보다 넓음, 가로 복도에서 몸 반폭 이상, 소품 있음·노트북·Kenney 책상·열린 책장 없음, 막는 가구·칸막이·팻말을 지나지 않는 간선만으로 문에서 모든 자리·칸 도달 — BFS), `monitor-screens.test.ts`(InstancedMesh 1·인스턴스 24, 자리마다 CRT 뒷면 위치·법선이 카메라 쪽, 같은 배열이면 색 버퍼 version 그대로), `furniture.test.ts`(다시 칠하기·코드 도형 prop 건너뛰기). 모델 이름으로 걸러 보던 `office-desks.test.ts`·`zone-rugs.test.ts`가 모델 이름이 바뀌자 빈 목록으로 통과하던 것을 찾아 개수 단언을 더했다. 에셋 파일 검사의 `KEPT_UNUSED`는 14개, 노트북·책상·열린 책장이 로드 목록에 없는지도 본다.
  - 역할: `role.test.ts`·`lead-label.test.ts` 등(직함·`팀장 N`), `overlay-css.test.ts`(`.roleBig > svg` 크기 = 7칸 × `ROLE_ICON_BIG_CSS_PIXEL`). 모자: `role-hats.test.ts`(역할 → 모자 표, 표 밖 `custom-worker`는 원래 이름·모자 없음, 20명 같은 모자도 InstancedMesh 1·geometry·재질 그대로, 6모양 = 메시 6·재질 1, 캡슐은 안 던짐, 색 C* ≤ 30·팀 색·상태색에서 ΔE 12 이상·정점 색은 그 모자 색뿐, dispose), `character-view-hats.test.ts`(걷기 → 앉아 타이핑 → 퇴장 동안 뼈 → 모자 상대 행렬·거리가 일정, 뼈가 실제로 움직임 — `bone.attach`를 `root.attach`로 바꾸면 실패하는 것을 확인, 기준점 = 머리 상자 윗면·배율 = 머리 폭), `character-pool.test.ts`(풀에서 빠지면 인스턴스도 빠짐, `roleIcon`이 바뀌면 view를 다시 만들어 모자 칸이 옮겨 감).
  - **검정 채움 실루엣 비교**(눈으로, 커밋 안 함): 960×608과 같은 px/단위·카메라 방향으로 사람을 나란히 세우고(앉아 타이핑·서기) `overrideMaterial` 검정으로 그려 모자 후보끼리 갈리는지 본다 — 리뷰어 단서를 이것으로 골랐다.
  - 글꼴: `assets/fonts/asset-files.test.ts`(WOFF2 둘·`OFL.txt`, 매직 번호, **크기·SHA-256이 공식 값과 같음**, 폴더 합계 1.5 MB 이하, 다른 파일 없음), `styles/fonts.test.ts`(`OVERLAY_FONT_FAMILY`가 IBM Plex Sans KR로 시작·`sans-serif`로 끝남, `@font-face` 400·600이 woff2 하나씩, `body` 글꼴, 제목 띠 CSS 하나만 빼고 모든 `*.module.css` 글꼴이 같음·뺄 파일이 실제로 있음·적어도 하나는 찾음), `app-title-bar-css.test.ts`(제목 띠는 Segoe 값·Plex 없음, 칩 넓은 문턱 ≥ 224), `sign-fonts-ready.test.ts`(준비 전엔 안 그림·준비되면 마지막 board로 한 번·거부돼도 그림·`fonts` 없으면 바로 준비), `text-measure.test.ts`(`onFontsLoaded` — `loadingdone`마다 부르고 멈추면 안 부름), `overlay-font-load.test.ts`(가짜 `OffscreenCanvas`·`document.fonts`로 글자 폭을 바꾼 뒤 이벤트 전엔 옛 줄임, 이벤트 뒤 전체 이름으로 다시 맞춤, 말풍선 폭은 한 번만 다시 잼, destroy 뒤엔 이벤트 무시). 글꼴 요청을 막고(404) 다시 그려 이름표·말풍선·팻말이 대체 글꼴로 빈 칸 없이 보이는지는 스크린숏으로 봤다.
  - 성능은 7단계와 같은 headless 상대 비교, 그리기 호출은 WebGL `draw*`를 감싸 프레임마다 센다.
- **9단계(팀 명판)**:
  - 명판 자리·크기(`sign-boards-place.test.ts`, WebGL 없이 three 객체 + `fitView` 투영): 명판이 앞 칸막이 패널 앞면(법선이 카메라 쪽)·윗단 띠 바로 아래, 몸 검정·밑 띠 = `TEAM_COLORS[z].accent`, 카드는 명판 왼쪽 끝 앞. **대문자 높이 투영** — 실제로 그린 글꼴 px(가짜 캔버스 기록)·명판 상자·`CAP_HEIGHT`로 대문자 키 위아래 점을 `fit.project`해 960×576·960×608에서 ≥ 7 CSS px. **카드 앞 가림 광선** — `buildRetroFurniture(PROPS, PARTITION_SEGMENTS)`(렌더러와 같은 가구)에 카드 면 5×5 점에서 `CAMERA_DIRECTION` 쪽으로 `Raycaster`를 쏴 아무 가구에도 안 닿음(고치기 전 명판 오른쪽 끝 자리는 Z0 25선 중 8선이 닿아 FAIL 확인). 카드가 그 구역 여섯 자리 이름표(역할 아이콘 포함 최대 폭) 자리와 10% 넘게 안 겹침(960×576). 앞 구역 머리 위 아이콘·말풍선은 보지 않는다([남은 것](../roadmap.md#9단계에서-남은-것)).
  - 보임·다시 그리기(`sign-boards.test.ts`, 도우미 `sign-boards-test-kit.ts`): 처음엔 모두 숨김, 빈 구역은 명판·카드 숨김, 같은 보드는 다시 안 그림, 이름이 바뀐 구역만 다시 그림, 카드가 생기면 명판도 다시 그림(`reserve`)·기다림만 바뀌면 카드만, `invalidate` 뒤 보이는 면만, 캔버스를 못 만들어도 안 던짐, dispose가 텍스처 9개(명판 4·카드 4·`+N팀` 1)를 놓음.
  - 면 그리기(`sign-face.test.ts`, 가짜 2D 컨텍스트): `plateText` 라틴만 대문자(한글·숫자·그리스 문자 그대로, `<img src=x>`도 글자 그대로 — S5), 검정 바탕·흰 글·흰 겹테 네 선, 가운데 줄임, `reserve`만큼 왼쪽을 비움, 글꼴 600·판 높이 × `NAME_FONT_SCALE`·대문자 키가 세로 가운데, 카드 흰/노랑·`+N팀` 검정/노랑, `sameNameFace`·`sameCountFace` 값 비교, `plateCanvasSize`의 `textureWidth`.
  - 배치: `retro-layout.test.ts`(구역마다 앞 칸막이 하나 — `ZONE_SIGNS` 자리·길이 96·구역 책상보다 남쪽·`PARTITION_SEGMENTS`에 듦, 북쪽 둘레는 `FRONT_PARTITIONS`에 없는 것으로 걸러 봄 — 최종 리뷰가 y 조건으로 거르고 같은 y를 다시 보던 동어반복을 잡음, 문에서 닿기 BFS가 앞 칸막이 포함), `office-props.test.ts`(막기·겹침·세로 통로 여유가 앞 칸막이를 `PROPS`로 그대로 봄 — 따로 두던 팻말 발자국 검사는 지움), `office-desks.test.ts`(앞 칸막이 가운데 x = 책상 묶음 가운데 ±1), `office-layout.test.ts`(명판 좌표·크기).
  - **장면 기반 깔개 없음**(`office-props.test.ts`): `buildRoom`·`buildRetroFurniture`(렌더러가 쓰는 함수)로 실제 장면 메시를 만들어, 이름에 `rug`가 없고 팀 강조색을 쓰는 메시는 칸막이 윗단 띠(`partition/partition-trim`, 바닥이 아닌 y > 0.5)뿐인지 본다. 처음엔 렌더러 원문을 `/rug/i`로 읽는 검사였는데 최종 리뷰에서 바꿨다. Kenney GLB 깔개는 비동기 로드라 여기서 못 보고 `rug-rectangle` 2개 검사가 맡는다. `zone-rugs.test.ts`(6~8단계 항목)는 깔개와 함께 지웠고, `role-hats.test.ts`의 예약 색은 상태색 + 팀 강조색이다(깔개 색 빠짐).
  - 성능은 8단계와 같은 headless 상대 비교. impeccable 검출기는 WebGL 텍스처 글을 못 보므로 명판은 스크린숏·위 테스트로 판정했다.
- 시간(최소 표시 시간·걷기 속도 등) 관련 단언은 노트북 성능 제한(배터리 낮음·부하 중 CPU 스로틀링) 상태에서는 흔들려 실패할 수 있다 — 충전·부하 없는 상태에서 다시 확인한다(hook 스크립트 시간 테스트와 같은 성격의 한계)

## 테스트 데이터

- 녹화 이벤트는 손으로 만들거나, 실제 세션에서 받아 **가리기를 거친 뒤** 저장소에 넣는다. 실제 경로·명령 원문을 그대로 넣지 않는다.
