# agent-office — 문서 허브

Claude Code 에이전트(메인·서브에이전트·병렬 세션)가 일하는 모습을 3D 사무실로 보여 주는 로컬 전용 데스크톱 앱입니다. Claude Code hook이 보낸 이벤트를 내 PC의 서버(`127.0.0.1`)가 받아 화면으로 중계하고, 화면은 에이전트마다 캐릭터 하나를 두고 하는 일에 따라 움직이며 말풍선으로 무엇을 하는지 보여 줍니다.

---

## 빠른 시작

```bash
# 1. 의존성 설치 (pnpm 12, Node 24) — git push 전 검사(.githooks/pre-push)도 이때 켜진다
pnpm install

# 2. turbo 원격 전송 끄기 (처음 한 번 — 보안 S7)
pnpm exec turbo telemetry disable

# 3. Claude Code hook 등록 (~/.claude/settings.json)
pnpm hooks:install

# 4. 서버 127.0.0.1:4280 + 화면 http://127.0.0.1:4281
pnpm dev
```

개발 서버에서 `?demo=all`(모든 상태 한 장면)·`?demo=cycle`(상태 순환)을 붙이면 실제 세션 없이 사무실을 볼 수 있습니다.

---

## 주요 문서

| 문서 | 설명 |
|---|---|
| [PRD](./prd.md) | 무엇을 만드는가, 상태·활동별 캐릭터 행동, 범위 밖 |
| [로드맵](./roadmap.md) | 0~9단계 목표·완료 기준·측정 결과 |
| [ADR 목록](./adr/README.md) | 주요 기술 결정 기록 4개 |

### 개발 규칙

| 문서 | 설명 |
|---|---|
| [프론트엔드 규칙](./frontend/conventions.md) | 화면·three.js 렌더링·상태, 팀 구역과 역할, 말풍선 배치 |
| [백엔드 규칙](./backend/conventions.md) | 서버·hook·이벤트 계약, 상태 분류 |

### 품질·보안

| 문서 | 설명 |
|---|---|
| [로컬 데이터 보안](./security/local-data.md) | S1~S8 — 듣는 주소, 비밀값 가리기, 바깥으로 보내지 않기, hook은 관찰만 |
| [테스트 전략](./testing/strategy.md) | 단계별 완료 기준, 패키지별 단위·통합 테스트, 테스트 데이터 |

### 운영

| 문서 | 설명 |
|---|---|
| [에셋 출처 대장](./operations/asset-provenance.md) | 3D 모델·그림·소리·글꼴의 출처와 라이선스 |

---

## 핵심 명령어

```bash
# 전체 개발 서버 시작 (서버 + 화면)
pnpm dev

# 데스크톱 앱 개발 실행 (electron-vite — pnpm dev와 동시에 못 씀)
pnpm --filter @agent-office/desktop app:dev

# Windows 설치 파일(NSIS) 만들기
pnpm --filter @agent-office/desktop exec install-electron   # 처음 한 번
pnpm --filter @agent-office/desktop dist

# hook 제거 (--purge는 설치기가 만든 홈 폴더까지 지움)
pnpm hooks:uninstall [--purge]

# 전체 빌드 · 테스트 · 타입 검사 · 린트
pnpm build
pnpm test
pnpm typecheck
pnpm lint
```

---

## 현재 단계 상태

| 단계 | 목표 | 상태 |
|---|---|---|
| 0. 골격 | 모노레포·앱 뼈대·CI | **완료** |
| 1. 이벤트 받기 | hook → 서버 `/events` → 비밀값 가리기 → WebSocket | **완료** |
| 2. 사무실 | 픽셀아트 사무실·캐릭터·상태별 행동·말풍선 | **완료** |
| 3. 데스크톱 앱 | Electron 트레이 상주, 기다림 OS 알림 | **완료** |
| 4. 여럿 | 서브에이전트·여러 세션(팀 구역)·승인 대기 강조 | **완료** |
| 5. 3D 사무실 | PixiJS → three.js 저폴리 디오라마 | **완료** |
| 6. 다듬기 | 디자인 점검, 캐릭터 누르면 최근 기록 | **완료** |
| 7. 리드 자리 | 쐐기형 섬 배치, 팀장석, 질문 말풍선 | **완료** |
| 8. 90년대 사무실 | 레트로 가구·역할 직함·역할 모자·IBM Plex Sans KR | **완료** |
| 9. 팀 명판 | 칸막이 검정 각인 명판·팀 색 띠 | **완료** |

단계별 측정과 남은 것은 [로드맵](./roadmap.md)을 확인하세요.

---

## 로컬 전용 원칙

모든 이벤트는 내 PC 안(`127.0.0.1`)에서만 오가고, 바깥으로 보내는 요청은 0입니다. 근거는 [ADR 001](./adr/001-local-only-hook-events.md), 지켜야 할 규칙은 [로컬 데이터 보안](./security/local-data.md)을 확인하세요.
