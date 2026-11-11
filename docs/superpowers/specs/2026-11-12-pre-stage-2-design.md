# 2단계 전 작업 설계 — "나를 기다림"을 틀리지 않게, 비밀값은 더 가리게

- 날짜: 2026-11-12
- 범위: [로드맵 "2단계 전 작업"](../../roadmap.md#2단계-전-작업) 9개 + 브레인스토밍에서 새로 찾은 것 2개
- 영향: shared · server · web · hooks(설치기만). **hook 스크립트(`hooks/agent-office-hook.mjs`)는 바꾸지 않는다** — 사용자가 다시 설치할 필요가 없어야 한다.
- 계약(`packages/shared`)을 바꾸므로 직렬로만(CLAUDE.md 병렬 규칙).

## 1. 왜 하나

이 화면은 다른 일을 하다가 곁눈질하는 관제판이다. 사용자가 꼽은 가장 치명적인 실패는 **Claude가 나를 기다리는데 화면이 다르게 보이는 것**이고, 그다음이 **비밀값이 말풍선에 보이는 것**이다(화면 공유·스크린숏으로 샌다). 2단계에서 이 상태를 그림(손 드는 캐릭터)으로 옮기기 전에 상태 규칙부터 바로잡는다.

사용자는 평소 **권한 확인을 건너뛰는 모드(bypass)** 로 Claude Code를 쓴다. 그래서 실제로 "나를 기다림"이 생기는 곳은 주로 ① Claude가 질문할 때(`AskUserQuestion`), ② 계획 승인을 기다릴 때(`ExitPlanMode`), ③ 일을 끝내고 다음 지시를 기다릴 때다. 승인 창(`PermissionRequest`)은 bypass에서는 거의 오지 않지만, 나중에 다른 사용자(승인 모드)를 위해 함께 바로잡는다.

## 2. 목표 · 비목표 · 반목표

**목표**
- "기다림"과 "끝남"을 사용자가 정한 대로 나눈다(§3.1).
- 순서 뒤바뀜·늦은 이벤트·버려진 이벤트 때문에 상태가 틀리게 보이는 경우를 없앤다.
- 사용자가 승인한 비밀값 꼴을 더 가린다.

**비목표**
- 그림·애니메이션·트레이·알림(2·3단계).
- `/ws` 읽기 토큰(사용자 결정: 3단계).
- 화면 목록의 디자인. 목록은 정렬과 상태 표시만 최소로 손본다.
- 새 의존성.

**반목표 (기술적으로 돌아가도 실패)**
- 끝난 세션마다 "기다림"이 떠서 진짜 질문이 묻히는 것 — 경보가 늘 울리면 아무도 안 본다.
- 가리기를 넓히다가 무슨 명령인지조차 알아볼 수 없게 말풍선 전체를 가리는 것.
- hook 스크립트를 바꿔서 사용자가 다시 설치해야 하는 것.

## 3. 결정한 것

### 3.1 기다림과 끝남 (사용자 결정)

| 상태 | 뜻 | 들어오는 이벤트 | 화면 |
|---|---|---|---|
| `waiting` | Claude가 내 답 없이는 한 발짝도 못 나간다 | `PreToolUse(AskUserQuestion)`, `PermissionRequest`(계획 승인 `ExitPlanMode` 포함), `Notification`(`permission_prompt`·`agent_needs_input`·`elicitation_dialog`·`elicitation_url_dialog`) | 눈에 띄게. 목록 맨 위. (3단계에서 트레이 주황·알림) |
| `done` | 일을 마치고 다음 지시를 기다린다 | `Stop`, `Notification(idle_prompt)` | 조용히. 하지만 **다음 지시(`UserPromptSubmit`)나 세션 종료 때까지 사라지지 않는다** |

**공식 문서 근거(2026-11-12 조사, [hooks 가이드](https://code.claude.com/docs/en/hooks-guide.md), [permission modes](https://code.claude.com/docs/en/permission-modes.md), [tools](https://code.claude.com/docs/en/tools-reference.md))와 그에 따른 규칙:**

- **`idle_prompt` = "Claude가 응답을 끝낸 지 약 60초, 그동안 사용자가 입력하지 않음"**(문서 정의). 뜻이 정확히 "끝남"이다 → 지금처럼 `idle`("쉬는 중")로 바꾸지 않고 **`done`으로 바꾼다**. 이미 `done`·`failed`면 그대로 둔다.
- **Esc로 끊으면 `Stop`이 오지 않는다**(문서 명시: "They don't fire on user interrupts"). 그래서 끊은 세션은 `working`에 남는데, 약 60초 뒤 오는 `idle_prompt`가 위 규칙으로 `done`으로 바꿔 준다. 질문·승인 창(`waiting`)에서 Esc로 끊은 경우도 차례가 끝난 것이므로 `idle_prompt`가 오면 `done`으로 바꾼다.
- **질문 창이 열려 있는 동안에는 `idle_prompt`가 오지 않는다고 본다** — 문서상 `idle_prompt`의 조건이 "응답을 끝낸 뒤"이고, 열린 창에는 전용 타입(`permission_prompt`·`elicitation_*`·`agent_needs_input`)이 따로 있기 때문이다. 문서에 "둘이 같이 오지 않는다"는 문장은 없으므로 §5에서 실제로 확인한다. **틀리면**(창이 열린 채 `idle_prompt`가 오면) 진짜 질문이 "끝남"으로 숨는다 — 그 경우 `waiting`은 `idle_prompt`로 바꾸지 않는 쪽으로 되돌린다.
- **계획 승인(`ExitPlanMode`)은 `PermissionRequest`로 온다**(문서: 계획 승인을 `PermissionRequest` hook으로 자동 승인하는 예시). bypass 모드에서는 이 창이 뜨지 않을 가능성이 높다(bypass가 자동 승인하지 않는 예외 목록에 `AskUserQuestion`은 있지만 `ExitPlanMode`는 없다). 그래서 `PreToolUse(ExitPlanMode)`만으로 `waiting`을 만들면 bypass에서 거짓 경보가 된다 → **`PreToolUse(ExitPlanMode)`는 지금처럼 "생각 중", `PermissionRequest(ExitPlanMode)`가 오면 `waiting`**, 말풍선 "계획 승인 기다림".
- **`AskUserQuestion`은 어떤 모드에서도 자동 승인되지 않는다**(문서 명시) → 지금처럼 `PreToolUse(AskUserQuestion)`이면 `waiting`.

### 3.2 30분 정리와 끝남 (제 판단)

지금 서버는 30분 동안 이벤트가 없는 세션을 통째로 지운다(`QUIET_SESSION_MS`). 그러면 §3.1의 "끝남은 사라지지 않는다"가 깨진다.

- 세션의 행 가운데 하나라도 `waiting`·`done`·`failed`이면 **30분 정리에서 뺀다.** `failed`(막힘)도 사용자가 봐야 하는 끝 상태라 `done`과 같이 다룬다(§3.1의 `idle_prompt` 예외와 같은 묶음).
- 대신 터미널을 그냥 닫아 `SessionEnd`가 오지 않은 경우를 위해 **안전 상한 12시간**(마지막 이벤트 기준)을 둔다. 12시간이 지나면 상태와 관계없이 지운다.
- 틀리면: 끝난 세션이 12시간 동안 남거나(너무 김), 일찍 사라진다(너무 짧음). 값 하나만 바꾸면 된다.

### 3.3 순서 뒤바뀜·늦은 이벤트

hook은 이벤트마다 따로 Node 프로세스로 뜨므로 도착 순서가 보장되지 않는다(Node 기동 편차 수십 ms). 문서상 발생 순서는 `PreToolUse` → `PermissionRequest` → `PostToolUse`지만, 도착은 뒤바뀔 수 있다.

1. **승인 창이 도구 시작보다 먼저 옴.** `PermissionRequest`(또는 `Notification(permission_prompt)`)로 `waiting/permission`이 된 행에, **같은 도구 이름의 `PreToolUse`가 2초 안에** 오면 상태를 바꾸지 않는다(`lastPreTool`만 갱신). 그 도구의 `PostToolUse`/`PostToolUseFailure`가 오면(승인됨·거절됨) 지금처럼 진행한다.
   - 한계(받아들임): `PermissionRequest`에는 `tool_use_id`가 없어 도구 **이름**으로만 맞춘다. 같은 이름의 도구를 병렬로 부르면 다른 호출의 Pre도 2초 안이면 무시될 수 있다. 틀리는 방향이 "기다림이 조금 더 오래 보임"이라 안전한 쪽이고, 승인이 끝나면 그 도구의 Post가 풀어 준다.
2. **끝난 서브에이전트에 늦게 온 이벤트.** `SubagentStop`으로 지운 key를 **60초 기억**하고, 그동안 그 key로 온 이벤트는 버린다(행을 다시 만들지 않는다).
3. **끝난 세션에 늦게 온 이벤트.** `SessionEnd`로 지운 세션도 **60초 기억**하고 그동안 온 이벤트는 버린다.
4. **`Stop` 뒤에 늦게 온 `PostToolUse`.** 행이 `done`이면 `PostToolUse`/`PostToolUseFailure`는 상태를 바꾸지 않는다(새 차례는 항상 `UserPromptSubmit`으로 시작하므로 안전하다). "끝난 도구" 기억(`finishedTools`)은 지금처럼 남긴다.

기억 맵들은 지금 `finishedTools`처럼 `sweep`에서 만료분을 지워 무한히 커지지 않게 한다.

### 3.4 버려지는 이벤트

- **본문 상한 64KiB → 1MiB**(사용자 결정). hook이 이미 1MiB까지만 보내므로 같은 값으로 맞춘다. 큰 본문도 서버는 메모리에서 잠깐 파싱한 뒤 허용 키만 남기고 버린다(S4·S6 그대로).
- **버린 이벤트 수 로그.** 지금 `dropped`는 메모리 카운터로만 센다. **1분마다, 지난 1분 동안 버린 것이 있을 때만** 서버 콘솔에 한 줄: 이유별 횟수만(`origin`·`host`·`content-type`·`token`·`body-limit`·`json`·`schema`). 요청 내용·헤더 값·토큰은 절대 쓰지 않는다(S4). 새 HTTP 경로는 만들지 않는다.

### 3.5 비밀값 가리기 넓히기 (사용자 결정 + 제 판단)

사용자가 승인한 꼴을 [보안 S4](../../security/local-data.md#s4-비밀값-가리기) 최소 목록에 더하고 가린다.

| 꼴 | 예 | 가리는 부분 |
|---|---|---|
| 값을 공백·`=`으로 주는 비밀 플래그 | `--password hunter2`, `--password=hunter2`, `--token abc`, `--api-key abc`, `--secret abc` | 값 |
| 붙여 쓰는 비밀번호 | `mysql -phunter2`, `mysqldump -phunter2`, `sshpass -p hunter2` | 값 |
| 사용자:비밀번호 | `curl -u admin:hunter2`, `curl --user admin:hunter2` | `:` 뒤 비밀번호(사용자 이름은 남겨도 됨 — 빌더 판단) |
| 인증 헤더 | `Authorization: Basic …`, `Authorization: token …`, `Proxy-Authorization: …` | 헤더 값 |
| 쿠키 | `Cookie: session=…`, `Set-Cookie: …` | 헤더 값 |
| 접두사 토큰 | GitLab `glpat-…`, npm `npm_…` | 토큰 전체 |

**조사 근거(2026-11-12)와 규칙 출처.** 표준 탐지 도구(gitleaks·trufflehog·detect-secrets·secretlint·GitHub secret scanning)는 **알림 도구**라 알림 피로를 피하려고 정밀도를 우선하고, 그래서 위 목록 대부분(공백으로 준 `--password x`, `mysql -p`, `sshpass -p`, `Cookie:`, `Proxy-Authorization:`)을 일부러 다루지 않는다([gitleaks 토론 #1399](https://github.com/gitleaks/gitleaks/discussions/1399)). 이 앱은 **표시 직전 가리기**라 오탐의 비용(글자 몇 개가 가려짐)이 누락의 비용(비밀 노출)보다 훨씬 싸다 — 그래서 업스트림보다 넓게 가리는 것이 맞다([OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)의 세션 식별자·비밀번호·토큰 마스킹 원칙).

| 꼴 | 출처 | 오탐 방지 |
|---|---|---|
| `curl -u`·`--user` | gitleaks `curl-auth-user` 규칙을 옮김 | gitleaks의 allowlist(placeholder `changeme`·`test`·`xxx`·`***`·`<user>:<pass>`·`$VAR`·`${VAR}`·`$(cmd)`·`{{var}}`)를 그대로 |
| `Authorization:`·`Proxy-Authorization:` | gitleaks `curl-auth-header`에서 **`curl` 문맥 조건을 뺀** 형태(셸 명령 어디서든) | 값 최소 8자, 토큰 문자 집합 |
| `glpat-` | gitleaks `gitlab-pat`(옛 고정 길이 20자) **+ GitLab 새 "routable" 형식**(`glpat-<base64url 27~300자>.<버전>.<길이+체크섬>`, 2025-07부터 GitLab.com 기본, [gitleaks 이슈 #1655](https://github.com/gitleaks/gitleaks/issues/1655)) | 접두사가 고유 |
| `npm_` | gitleaks `npm-access-token`(`npm_` + 36자, [npm 새 토큰 형식](https://github.blog/security/announcing-npms-new-access-token-format/)) | 접두사 + 뒤 경계 |
| 비밀 플래그(`--password` 등) | 업스트림에 공백 구분 규칙 없음 → gitleaks `generic-api-key`를 참고해 직접 작성 | `curl-auth-user`의 placeholder allowlist 재사용, `--password-file` 같은 파일 경로 플래그 제외 |
| `mysql -p`·`mysqldump -p`·`sshpass -p` | 업스트림 없음 → 직접 작성 | `mysql` 계열은 `-p`에 **값이 붙어 있을 때만**(단독 `-p`는 비밀번호를 묻는 옵션이라 제외), placeholder allowlist |
| `Cookie:`·`Set-Cookie:` | 업스트림 없음 → 직접 작성 | `key=value; …`를 값 단위로 나누는 것이 믿을 만하지 않아 **헤더 값 전체**를 가린다(업계 관행) |

- **애매하면 가린다**(제 판단, 위 조사 근거). 평범한 글이 가려지면 몇 글자를 못 읽는 것으로 끝나지만, 비밀번호가 보이면 되돌릴 수 없다.
- 단, **값 부분만** 가린다. `curl -u admin:[가림:…] https://…`처럼 무슨 명령인지는 보여야 한다(반목표).
- 표기는 지금처럼 `[가림:<종류>]`. 종류 이름은 빌더가 정한다(gitleaks 규칙 이름이 있으면 그것을).
- 1단계의 원칙을 그대로 지킨다: 가린 뒤 자른다, 정규식은 선형 시간(1단계 성능 테스트와 같은 방식으로 새 규칙도 적대적 입력 성능 테스트), "가리면 안 되는 예" 테스트를 새 규칙마다 둔다(예: `--password-file ./p.txt`의 파일 경로, `git commit -p`, `ls -p`, `npm install`).
- 보안 규칙 S4 최소 목록 문구는 머지 뒤 docs-writer가 고친다.

### 3.6 잔손질

- **MCP 도구 이름 분류를 단어 단위로.** `mcp__서버__get_edition`이 "고치기"로, `list_posts`가 "보내기"로 분류되는 문제. 이름을 `_`·`-`·대소문자 경계로 단어로 나눈 뒤 동사가 **단어 전체**와 맞을 때만 고른다. `readme_update`·`unread_count` 같은 예를 테스트로 고정한다.
- **세션 묶음 제목.** 서브에이전트가 자기 worktree에서 일하면 그 행의 `folder`가 worktree 폴더라, 묶음 제목이 그것으로 붙는다. 화면이 세션 묶음 제목을 **메인 에이전트 행(`agentId === null`)의 폴더·브랜치**에서 가져오고, 메인 행이 없을 때만(예: 서버를 세션 도중에 켬) 첫 행에서 가져온다. 서버 계약은 바꾸지 않는다.
- **화면 메시지 검사·에러 경계.** 화면은 지금 메시지의 `type`만 본다. **Zod 없이** 손으로 쓴 타입 가드로 `ScreenMessage`의 필드 타입까지(문자열·null·허용된 `status`·`activity`·`waitingReason` 값·숫자) 검사해, 모양이 틀린 메시지는 버린다. 1단계 설계 §4.6의 "화면 번들에 Zod가 들어가지 않음" 원칙을 지킨다(제 판단). 허용 값 목록은 shared의 상수(`STATUSES` 등)를 그대로 쓴다. 목록을 React 에러 경계로 감싸 한 행 때문에 화면 전체가 하얗게 되지 않게 한다.
- **목록 정렬·표시(최소).** 세션 묶음은 `waiting` 행이 있는 묶음이 위로. 묶음 안에서는 `waiting` 행이 위로. `waiting` 행은 굵게 등 한눈에 구별되게(디자인은 2단계에서 다시 그린다). 그 밖의 순서는 지금처럼.
- **설치기.** `prepareHomeFiles`(token·server.json·hook.mjs·표시 파일)를 settings.json 재확인 **뒤로** 옮겨, "설정이 바뀌어 멈춤"으로 끝나면 홈 폴더도 그대로 두게 한다. settings.json은 **한 번 읽은 바이트로** 파싱과 재확인 스냅샷을 함께 만든다(두 번 읽는 사이 틈 없앰). `uninstall.mjs`도 같다.

## 4. 제약

- [CLAUDE.md](../../../CLAUDE.md)·[보안 규칙](../../security/local-data.md) S1~S8 그대로. 특히 `/events`는 어떤 경우에도 본문 없는 204, 가리기 전 글은 함수 밖으로 나가지 않음, 화면은 텍스트로만.
- 새 의존성 없음. TypeScript strict, `any` 금지, kebab-case.
- hook 스크립트는 바꾸지 않는다. 설치기 테스트는 임시 경로만(`runCli` 가드 그대로).
- 사용자의 실제 `~/.claude/settings.json`은 건드리지 않는다(이번 범위에 설치 작업 없음).

## 5. 확인 방법

**원칙: 사용자에게 손일을 시키지 않는다.** 이 도구는 사용자가 에이전트를 돌보는 부담을 줄이려고 만든 것이다.

- 각 규칙을 단위 테스트로(상태 규칙은 `state.test.ts`, 가리기는 `redact.test.ts`, 분류는 `classify.test.ts`, 화면은 jsdom 테스트, 설치기는 임시 경로).
- **재현 테스트(컨트롤러):** 실제 hook 입력 모양 그대로의 이벤트 순서(질문 → Esc → `idle_prompt`, `Stop` 뒤 늦은 Post, `PermissionRequest`가 Pre보다 먼저, `SubagentStop` 뒤 늦은 이벤트, 64KiB 넘는 본문)를 실행 중인 서버에 `POST /events`로 넣고 WS 스트림으로 상태를 확인한다. 승인 모드 세션이 없어도 승인 창 흐름을 이렇게 확인한다.
- **실제 세션 확인(컨트롤러 혼자, 이 PC에 이미 설치된 hook으로):**
  - 차례가 끝남 → "끝남", **1분이 지나도** "끝남" 그대로(`idle_prompt`), 다음 지시 때 "생각 중".
  - 서브에이전트가 worktree에서 일해도 묶음 제목이 메인 세션 폴더.
  - 큰 파일(64KiB 넘게) Read 뒤에도 상태가 갱신된다.
  - 가짜 비밀값(§3.5의 꼴)을 넣은 명령 → 말풍선에서 값만 가려짐, WS 스트림에 원문 없음.
- **질문 창이 열린 채 60초가 지나면 `idle_prompt`가 오는지(§3.1의 가정):** 컨트롤러가 사용자에게 어차피 묻는 순간(★① 질문)에 서버와 WS 기록기를 켜 두고 이벤트를 기록한다. 사용자가 할 일은 평소처럼 답하는 것뿐이다. 결과가 가정과 다르면 §3.1의 대체 규칙으로 바꾼다.

## 7. 나누는 방식과 승인 (조사 근거로 정함)

**근거:** Google 엔지니어링 가이드("Small CLs" — 변경 하나에 독립된 것 하나), DORA 연구(작은 배치가 속도·안정성 모두에 유리), 코드 리뷰 연구(수백 줄을 넘으면 결함 발견률이 크게 떨어짐), stacked diffs 관행(작은 변경을 순서대로 쌓아 리뷰). 반대로 서로 기대는 변경을 반쪽만 머지하면 main 동작이 어색해지므로 **"한 동작 변화, 혼자 머지·되돌리기 가능"** 단위로 나눈다.

| # | 브랜치 | 영향 | 순서 |
|---|---|---|---|
| ① | 기다림·끝남(§3.1·§3.2) | shared·server | 먼저 |
| ② | 순서 가드·유령 행(§3.3) | server | ① 위에 쌓음(같은 `state.ts`) |
| ③ | 버려지는 이벤트(§3.4) | server(`app.ts`·`server.ts`) | ①·②와 따로 |
| ④ | 가리기 넓히기(§3.5) | server(`redact.ts`) | 따로 |
| ⑤ | 화면(묶음 제목·정렬·메시지 검사·에러 경계) + MCP 단어 분류(§3.6) | web·shared | 따로(shared는 ①과 겹치지 않게 ① 뒤) |
| ⑥ | 설치기(§3.6) | hooks | 따로 |

- 브랜치마다 리뷰(`reviewer`·필요하면 `security`)를 따로 받고, **main에도 따로** 들어간다 — 문제가 생기면 그 하나만 되돌린다.
- **사용자 승인은 두 번:** ★① 계획 확인 한 번, ★② 여섯 브랜치가 모두 끝난 뒤 리포트 하나로 한 번(보안 규칙 변경인 ④의 "가려짐/안 가려짐" 예시표를 맨 위에). 승인 뒤 ①→②→③→④→⑤→⑥ 순서로 하나씩 머지한다. 리뷰에서 큰 문제가 나온 브랜치는 빼고 나머지를 승인받는다.

## 6. 빌더에게 맡기는 것

- 각 규칙의 정확한 정규식·가림 종류 이름·테스트 예(§3.5의 "가리면 안 되는 예"는 최소 목록).
- 기억 맵의 자료 구조, 2초·60초·12시간을 상수로 둘 위치.
- 화면 `ScreenMessage` 타입 가드를 web의 어느 파일에 둘지(shared에 두려면 Zod 없는 순수 함수여야 한다).
- 에러 경계의 대체 화면 문구(짧게, 텍스트로만).
- `waiting` 행을 구별하는 최소 표시 방법.
