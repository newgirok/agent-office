# Architecture Decision Records

주요 기술 결정과 그 근거를 기록한다. 결정을 되돌리거나 바꿀 때 이 문서를 먼저 본다.

형식: `상태` → `결정` → `배경` → `근거 (조사)` → `결과`. 상태는 `Proposed`(사용자 승인 전) · `Accepted` · `Superseded (ADR n)`.

| ADR | 제목 | 상태 |
|---|---|---|
| [ADR 001](./001-local-only-hook-events.md) | 로컬 전용 — Claude Code hook 이벤트를 127.0.0.1 서버가 받아 화면으로 중계한다 | Accepted |
| [ADR 002](./002-stage-0-stack.md) | 0단계 스택 — hook·화면·서버 기술 선택과 이벤트 분류 | Accepted (렌더러 결정만 Superseded (ADR 004)) |
| [ADR 003](./003-stage-3-desktop-stack.md) | 3단계 데스크톱 스택 — Electron 45·electron-vite·electron-builder·@electron/fuses | Accepted |
| [ADR 004](./004-stage-5-three-renderer.md) | 5단계 렌더러 — PixiJS 8 → three.js r187 저폴리 디오라마 | Accepted |
