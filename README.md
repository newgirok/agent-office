# Agent Office

![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=node.js&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black) ![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=three.js&logoColor=white) ![Electron](https://img.shields.io/badge/Electron-45-47848F?style=flat-square&logo=electron&logoColor=white) ![pnpm](https://img.shields.io/badge/pnpm-12-F69220?style=flat-square&logo=pnpm&logoColor=white)

Claude Code 에이전트(메인·서브에이전트·병렬 세션)가 일하는 모습을 3D 사무실로 보여 주는 로컬 전용 데스크톱 앱.

<p align="center">
  <img src="assets/demo/office.gif" alt="Agent Office 3D 사무실" width="824">
</p>

에이전트가 파일을 읽으면 서류를 뒤적이고, 코드를 쓰면 타이핑하고, 승인을 기다리면 손을 든다. 무엇을 하는지는 말풍선으로, 기다림·막힘은 트레이 아이콘과 OS 알림으로 알려 준다.

## 동작 방식

```
Claude Code hook (SessionStart · PreToolUse · Stop ...)
  → server   (127.0.0.1:4280 — 이벤트 수신 · 상태/활동 분류)
  → WebSocket 실시간 중계
  → web      (React + Three.js — 에이전트마다 캐릭터 하나, 상태별 애니메이션)
  → desktop  (Electron — 트레이 상주 · 승인 대기 알림)
```

모든 데이터는 내 PC 안에서만 오간다 → [로컬 데이터 보안 규칙](docs/security/local-data.md)

## 빠른 시작

```bash
pnpm install
pnpm hooks:install         # ~/.claude/settings.json에 hook 등록
pnpm dev                   # 서버 127.0.0.1:4280 + 화면 http://127.0.0.1:4281
```

개발 서버에서 `?demo=all`을 붙이면 사무실의 모든 상태를 바로 볼 수 있습니다. hook 제거는 `pnpm hooks:uninstall`.

## 문서

| 영역 | 링크 |
|---|---|
| 제품 | [PRD](docs/prd.md) · [Roadmap](docs/roadmap.md) |
| 개발 | [프론트엔드 규칙](docs/frontend/conventions.md) · [백엔드 규칙](docs/backend/conventions.md) · [ADR 목록](docs/adr/README.md) |
| 품질 | [테스트 전략](docs/testing/strategy.md) · [로컬 데이터 보안](docs/security/local-data.md) |
| 운영 | [에셋 출처 대장](docs/operations/asset-provenance.md) |

전체 문서 인덱스 → [docs/README.md](docs/README.md)

## 라이선스

[MIT 라이선스](LICENSE)로 배포됩니다.
