# 로드맵

각 단계는 [테스트 전략](./testing/strategy.md)의 완료 기준을 통과해야 끝난다.

| 단계 | 내용 | 완료 기준 | 상태 |
|---|---|---|---|
| **0. 골격** (직렬) | 0단계에서 정할 것([ADR 001](./adr/001-local-only-hook-events.md#0단계에서-정할-것)) 확정, 모노레포·앱 뼈대·CI, `CLAUDE.md` 명령어 채우기 | `pnpm install` 뒤 `dev`·`typecheck`·`lint`·`test`가 빈 앱으로 돈다, CI 통과 | **완료** — "CI 통과"는 GitHub Actions 계정 예산 때문에 실제로 돌리지 않고, 로컬 확인(Windows·Node 24, `turbo run typecheck lint test build --force` 10/10)으로 대신했다(Linux·Node 26은 미확인) |
| **1. 이벤트 받기** | hook 스크립트 → 서버 `/events` → 계약 검사 → 비밀값 가리기 → WebSocket. 화면은 글 목록으로만 | 실제 Claude Code 세션의 이벤트가 글 목록에 500ms 안에 뜬다, 서버를 꺼도 Claude Code가 평소대로 돈다, 보안 S1~S5·S8 점검 통과 | **완료** — 실제 세션으로 확인: 지연 5~26ms(목표 500ms 이하), 서버를 꺼도 hook은 170~200ms 안에 종료 코드 0·출력 없이 끝남. 이벤트 12종 중 `PermissionRequest`·`StopFailure`는 실제 세션에서는 아직 못 봄(다른 10종은 확인) |
| **2. 사무실** | 픽셀아트 사무실·캐릭터 하나·상태·활동별 행동·말풍선 | PRD의 상태·활동 → 행동 표가 메인 에이전트 하나로 모두 보인다(스크린숏) | **완료**(2026-11-13) — `?demo=cycle`로 설계 §5.1 표의 14가지 (상태, 활동) 조합을 메인 하나로 상태 변화 감지 방식으로 찍은 스크린숏 묶음 + 실제 세션(읽기·고치기·실행·검색·서브에이전트·기다림) 스크린숏. 전력: 보일 때 17.7ms/s, 다른 탭에 가렸을 때 0.8ms/s(12fps, document.hidden이면 ticker 멈춤) |
| **3. 데스크톱 앱** | Electron 트레이 상주 앱 — 트레이 아이콘 색(회색 없음·초록 일함·**노랑** 누군가 기다림), 기다림 시작 때 OS 알림, 트레이 클릭으로 작은 사무실 창(항상 위 선택), 메뉴(창 열기·로그인 시 시작(기본 꺼짐)·끝내기), 승인 버튼 없음. 서버는 앱 안에서 그대로 돌린다. `/ws` 연결에 읽기 전용 토큰 추가(지금은 Origin·Host만 검사 — [보안 규칙 한계](./security/local-data.md#s2-다른-웹사이트가-엿보지-못하게)). 패키징·자동 시작·업데이트 같은 기술 결정은 이 단계에서 새 ADR로. 2단계에서 설계 조건으로 넘긴 것: 1배 배율에서 말풍선 폭을 비례로 줄이고 "일하는 중" 말풍선은 숨기기, 사무실 밖 UI(제목·연결 상태 등)는 세로 16px 이하 높이 예산, Windows 화면 배율 125%·150%에서도 기기 픽셀 기준 정수 배율 유지, 캐릭터 텍스처 캐시 비우기(지금은 무한정 쌓임), 서버 비밀값 가리기에서 양방향 제어 문자(`\u202E` 등) 제거 | 사용자 확인 + 터미널 없이 트레이에서 켜고 끌 수 있다 | 시작 전 |
| **4. 여럿** | 서브에이전트 캐릭터, 세션 여럿(팀 자리), 승인 대기 강조. 2단계에서 넘긴 것: 말풍선 겹침 피하기(이웃 말풍선·회의실 칸 간격 24px < 말풍선 최대폭 192px), 휴게 공간 자리에서도 기다림이면 손 들기 | worktree 세션 2개 + 서브에이전트를 동시에 돌려 캐릭터가 맞게 나뉜다 | 시작 전 |
| **5. 다듬기** | impeccable 디자인 점검, 캐릭터 누르면 최근 기록, 소리(선택). 2단계에서 넘긴 것: 말풍선 사이 간격 다듬기, 글 목록을 열면 연결 상태 줄이 중복되는 것, 퇴장 중(문으로 걸어 나가는 동안) 말풍선 처리 | 사용자 확인 | 시작 전 |

## 2단계 전 작업 — 완료(2026-11-12)

1단계 리뷰·사용자 결정으로 남았던 것. 6개 작업 브랜치로 끝냈다.

- **비밀값 가리기 넓히기**([보안 S4](./security/local-data.md#s4-비밀값-가리기) 최소 목록도 같이 반영): `curl -u`·`--user`·`-U`·`--proxy-user`, mysql·mariadb·sshpass의 `-p<값>`, `Authorization`·`Proxy-Authorization`·`Cookie`·`Set-Cookie` 헤더, GitLab 토큰(`glpat-`)·npm 토큰(`npm_`), `--password`류 플래그. 전체 가려짐/안 가려짐 표는 `apps/server/src/redact.ts` 주석.
- 서버 `/events` 본문 상한을 64KiB → 1MiB로.
- `PermissionRequest`·`Notification(permission_prompt)`이 `PreToolUse`보다 먼저 오면 2초 동안 "승인 기다림"이 덮이지 않는 순서 가드.
- 버린 이벤트 수를 1분마다 서버 콘솔에 남긴다(이유별 횟수만, 요청 내용은 안 남김).
- MCP 도구 이름 동사 규칙을 단어 단위로(글자 포함이 아니라) — `edit`·`get` 같은 짧은 동사가 이름 중간 글자와 맞던 오분류를 없앴다.
- 서브에이전트·세션 종료 뒤 늦게 도착한 이벤트가 지운 행을 다시 만드는 문제 — 60초 기억으로 막았다.
- 서브에이전트 세션 묶음 제목이 서브에이전트 자신의 폴더로 붙던 문제 — 메인 행 기준으로 고쳤다.
- 화면 쪽 WebSocket 메시지 형태 검사를 shared 상수 배열 기반으로 더 촘촘히, React 에러 경계 추가.
- 설치기 다듬기 — 홈 폴더 준비(`prepareHomeFiles`)를 settings.json 재확인(F8) 뒤로 옮기고, settings를 한 번만 읽는다.

확인됨: 질문 창(`AskUserQuestion`)이 63분 열려 있어도 `Notification(idle_prompt)`로 `done`이 되지 않는다(설계 §3.1 가정 확인).

### 남은 후속 작업

- 실제 승인 모드(bypass 아님)에서 승인 순서 가드 확인
- 병렬로 부른 다른 도구의 `PostToolUse`가 승인 `waiting`을 덮는 한계(1단계부터 있던 것)
- 세션 id 길이·모양 상한(`packages/shared` 계약 변경 필요)
- `secret-assignment`의 따옴표·`$(…)` 뒤 꼬리 누수(예: `DB_PASSWORD="fake"pass9` — main에도 있던 것)
- 따옴표로 감싼 플래그(`'-phunter2'`)·줄 맨 앞 `-p<값>`이 안 가려지는 것
- `replaceMatches`·`maskAttachedP`의 정규식 반복에 빈 일치 방어가 없음(지금은 전제로만 막음)
- bypass 모드에서도 `AskUserQuestion`에 `PermissionRequest`가 와서 말풍선이 "승인 기다림: AskUserQuestion"이 되는 것(상태 `waiting`은 맞음)
- Windows 테스트 워커가 가끔 비정상 종료하거나 부하 시 시간 초과
- 에러 경계 테스트에서 React가 남기는 콘솔 출력
- `SubagentStop`이 행 없이 오면 끝난 key를 기억에 안 남김
- `forgetFinishedToolsForSession`을 단독으로 검증하는 테스트가 없음
