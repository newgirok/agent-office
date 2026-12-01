# agent-office

Claude Code 에이전트(메인·서브에이전트·병렬 세션)가 일하는 모습을 **3D 사무실**로 보여 주는 **로컬 전용** 웹 화면.
에이전트가 파일을 읽으면 서류를 뒤적이고, 코드를 쓰면 타이핑하고, 승인을 기다리면 손을 든다. 무엇을 하는지는 말풍선으로 보여 준다.

이 파일은 이 저장소에서 일하는 모든 에이전트가 먼저 읽는 규칙이다. 자세한 내용은 아래 문서에 있고, 문서와 이 파일이 다르면 문서를 고치고 이 파일도 맞춘다.

---

## 문서 지도

| 알고 싶은 것 | 문서 |
|---|---|
| 무엇을 만드는가 · 범위 밖 | [docs/prd.md](docs/prd.md) |
| 단계와 완료 기준 | [docs/roadmap.md](docs/roadmap.md) |
| 구조 결정과 근거 | [docs/adr/](docs/adr/README.md) |
| 화면(웹) 규칙 | [docs/frontend/conventions.md](docs/frontend/conventions.md) |
| 서버·hook 규칙 | [docs/backend/conventions.md](docs/backend/conventions.md) |
| **로컬 데이터 보안 규칙** | [docs/security/local-data.md](docs/security/local-data.md) |
| 테스트 | [docs/testing/strategy.md](docs/testing/strategy.md) |
| 에셋 출처 | [docs/operations/asset-provenance.md](docs/operations/asset-provenance.md) |

## 명령어

```
pnpm install          # 의존성 (pnpm 12, Node 24) — git push 전 검사(.githooks/pre-push)도 이때 켜진다
pnpm exec turbo telemetry disable   # 처음 한 번 — 바깥으로 보내지 않기(S7)
pnpm dev              # scripts/dev.mjs — 실행마다 읽기 토큰을 만들어 서버 127.0.0.1:4280 + 화면 http://127.0.0.1:4281
                      # 개발 서버에서 ?demo=all·?demo=cycle로 사무실 모든 상태를 바로 봄(프로덕션 번들 제외)
pnpm --filter @agent-office/desktop app:dev   # 데스크톱 앱 개발 실행(electron-vite dev) — 앱이 자체로 4280을 쓰므로 pnpm dev와 동시에 못 씀
pnpm --filter @agent-office/desktop dist      # Windows 설치 파일(NSIS) — web build → electron-vite build → electron-builder. 처음 돌리기 전 `pnpm --filter @agent-office/desktop exec install-electron`으로 Electron 바이너리를 받는다(설치 때 자동으로는 안 받음)
pnpm hooks:install    # ~/.claude/settings.json에 hook 등록 (🔴 승인 필수 영역)
pnpm hooks:uninstall [--purge]  # hook 제거, --purge는 설치기가 만든 홈 폴더까지 지움
pnpm build            # 화면·데스크톱 빌드(turbo run build — Vite·electron-vite)
pnpm test             # Vitest (모든 패키지)
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint
pnpm format           # Prettier (확인만: pnpm format:check)
```

---

## 작업 흐름

superpowers 플러그인의 흐름을 따르고, 아래 ★ 지점에서는 반드시 사용자에게 멈춰 묻는다.

1. **기획** — superpowers `brainstorming` → `writing-plans`. 계획에 작업마다 영향받는 곳(web·server·shared·hooks·desktop)과 아래 [승인 필수 영역](#승인-필수-영역) 해당 여부를 적는다.
   - ★ 승인 ① 사용자가 범위·계획을 확인한다.
2. **구현** — superpowers `using-git-worktrees` + `subagent-driven-development`. 작업마다 브랜치 하나, typecheck·test 통과까지.
3. **검수** — 아래를 모두 통과해야 다음으로 간다. 실패하면 구현으로 되돌리고, 두 번 되돌려도 안 되면 사용자를 부른다.
   - `reviewer` 에이전트 — 이 저장소 규칙 기준 코드 리뷰 (superpowers 리뷰와 별개로 **항상** 부른다)
   - `security` 에이전트 — 서버·hook·이벤트 처리·말풍선 표시·설정 파일을 건드렸을 때
   - 화면 확인 — playwright-cli로 띄워 스크린숏, 디자인은 impeccable로 점검
   - ★ 승인 ② 사용자는 코드가 아니라 **리뷰 리포트와 스크린숏**을 보고 판단한다.
4. **머지** — superpowers `finishing-a-development-branch`의 로컬 머지. **PR은 쓰지 않는다.**
   - worktree에서 최신 `main` 위로 올리고(`git rebase main`) 검사(`pnpm format:check && pnpm turbo run typecheck lint test build`)를 통과시킨다.
   - main 폴더에서 `git merge --ff-only <작업 브랜치>` → `git push origin main`(push 전 검사가 한 번 더 돈다) → worktree·로컬 브랜치를 지운다.
   - 원격에는 `main`만 둔다. CI는 main push 뒤 확인한다(Linux·Node 24. 전체 조합은 Actions에서 손으로 실행).
5. **문서** — 머지 뒤 `docs-writer` 에이전트가 docs를 반영한다.

## 승인 필수 영역

아래를 건드리는 작업은 계획에 🔴 를 붙이고, 사용자 승인 없이 진행하지 않는다.

- 사용자의 Claude Code 설정(`~/.claude/settings.json`)을 바꾸는 일 — hook 설치·수정·삭제
- 저장소 밖(인터넷)으로 무엇이든 보내는 코드 — 텔레메트리·분석·외부 CDN·원격 로그
- 서버가 듣는 주소·포트, Origin·Host 검사 규칙
- 에이전트 이벤트를 디스크에 남기는 기능과 그 보관 기간
- 새 에셋(그림·소리·글꼴) — 출처·라이선스를 [에셋 출처 대장](docs/operations/asset-provenance.md)에 먼저 적는다
- 새 의존성 추가
- git hook(`.githooks/`) 추가·수정 — push 때 이 PC에서 자동으로 실행된다
- main 머지

## 병렬 규칙

- **0단계(골격)는 직렬로만.** 뼈대가 없을 때 나눠 돌리면 서로 다른 구조가 생긴다.
- **이벤트 계약(`packages/shared`)을 바꾸는 작업은 동시에 하나만.** web·server 둘 다 기댄다.
- **병렬은 web과 server처럼 앱이 갈릴 때만.** 같은 앱 안에서 나누지 않는다.
- **docs 수정은 머지 뒤 `docs-writer`가 한 번에.** 작업 브랜치에서는 docs를 고치지 않는다(ADR 새로 쓰기는 예외).

## 꼭 지킬 것

- 이 화면은 **보기만 한다.** 화면에서 에이전트를 조작하거나 Claude Code에 무엇을 보내지 않는다.
- hook은 **관찰만 한다** — stdout에 아무것도 쓰지 않고, 항상 0으로 끝나고, 서버가 꺼져 있어도 Claude Code를 늦추지 않는다([보안 규칙](docs/security/local-data.md)).
- 말풍선 글은 항상 **텍스트로만** 그린다(`innerHTML` 금지). 비밀값은 서버에서 가린 뒤 내보낸다.
- **example-repo 저장소의 에셋(그림·모델·소리)은 쓰지 않는다.** 구조와 문서 형식만 참고한다.
- TypeScript strict, `any` 금지. 파일·폴더 이름은 kebab-case.

## 커밋

- `type(scope): 한국어 요약 — 세부` 형식. 예: `feat(server): hook 이벤트 받기 — POST /events, 계약 검사`
- type: `feat`·`fix`·`refactor`·`test`·`docs`·`chore` / scope: `web`·`server`·`shared`·`hooks`·`desktop`·`docs`
- 제목·본문 모두 문장(`~한다.`·`~했다.`)으로 끝내지 않고 명사형 어구로 끝낸다. 예: `복원한다.` → `복원`, `테스트를 더했다.` → `테스트 추가`.
- 커밋 메시지에 `Co-Authored-By` 줄을 넣지 않는다.
- main 폴더에서 직접 고치지 않는다 — main 폴더는 hook이 실제로 쓰는 앱이다. worktree 작업 브랜치에서 커밋하고, 검수·★승인 ② 뒤 main에 fast-forward로 넣어 push한다(작업 흐름 4). 강제 push(`--force`) 금지.
