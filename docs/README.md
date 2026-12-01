# agent-office — 문서 허브

Claude Code 에이전트가 일하는 모습을 3D 사무실로 보여 주는 로컬 전용 웹 화면. Claude Code hook이 보낸 이벤트를 내 PC의 서버(`127.0.0.1`)가 받아 브라우저 화면으로 중계하고, 화면은 에이전트마다 캐릭터 하나를 두고 하는 일에 따라 움직이며 말풍선으로 무엇을 하는지 보여 준다.

## 문서

| 문서 | 내용 |
|---|---|
| [PRD](./prd.md) | 무엇을 만드는가, 상태별 행동, 범위 밖 |
| [로드맵](./roadmap.md) | 단계와 완료 기준 |
| [ADR](./adr/README.md) | 구조 결정과 근거 |
| [프론트엔드 규칙](./frontend/conventions.md) | 화면·렌더링·상태 |
| [백엔드 규칙](./backend/conventions.md) | 서버·hook·이벤트 계약 |
| [로컬 데이터 보안](./security/local-data.md) | S1~S8 — 데이터가 이 PC 밖으로 새지 않게 |
| [테스트 전략](./testing/strategy.md) | 단계별 완료 기준과 테스트 |
| [에셋 출처 대장](./operations/asset-provenance.md) | 3D 모델·그림·소리·글꼴의 출처와 라이선스 |

## 빠른 시작

```
pnpm install          # 의존성(pnpm 12, Node 24)
pnpm hooks:install    # ~/.claude/settings.json에 hook 등록 (승인 필수 영역)
pnpm dev              # 서버 127.0.0.1:4280 + 화면 http://127.0.0.1:4281
```

데스크톱 앱 실행·설치 파일 만들기, 검사 명령은 [`CLAUDE.md`](../CLAUDE.md)의 명령어 절에 있다.
