# ADR 004: 5단계 렌더러 — PixiJS 8 → three.js r187 저폴리 디오라마

**상태:** Accepted (2026-11-15 사용자 승인 — 5단계 ★①, 새 의존성 `three`·`@types/three`·`pixi.js` 제거. 팻말 글을 3D 텍스처로 그리는 것은 2026-11-16 ★② 답). [ADR 002](./002-stage-0-stack.md)의 **렌더러 결정만** 대체한다 — hook·서버·이벤트 분류 결정은 그대로다.

## 결정

- **렌더러**: `three@^0.187.0`(r187, web dependencies) + `@types/three`(devDependencies). `pixi.js`는 지웠다. 사무실은 직교 카메라로 내려다보는 저폴리 아이소메트릭 디오라마(나무 바닥·크림 벽·갈색 받침, 빛 셋)이고, 창 비율이 바뀌면 방 전체가 드는 가장 큰 확대로 꽉 채운다(레터박스 띠 없음).
- **렌더러 경계**: `three`·`three/addons/*`는 `apps/web/src/lib/render3d/` 안에서만 import한다. `lib/render/`(감독·팀 배정·쉬기·말풍선 배치·투영 계산)는 렌더러를 모른다. 화면은 `render3d/three-renderer.ts`를 동적 `import()`로만 부른다(별도 청크). ESLint `no-restricted-imports`로 막는다.
- **에셋**: CC0만 — Kenney Furniture Kit 2.0(가구)·Kenney Mini Characters 2.0(사람 캐릭터 13명, 같은 골격의 클립). 같은 출처 파일로만 읽는다(`data:`·`blob:`·외부 URI 없음, Draco·Meshopt·Basis 압축 없음). 출처는 [에셋 대장](../operations/asset-provenance.md).
- **가볍게**: 30fps 상한, 숨김이면 그리기 멈춤, 반복 가구는 인스턴싱·한 번 쓰는 가구는 합치기, 정적 그림자는 굽기(캐릭터는 발밑 블롭), 픽셀 비율 상한 2 + 그리는 픽셀 예산.
- **글은 그대로 DOM**: 말풍선·이름표·아이콘은 DOM 오버레이(`textContent`·SVG `createElementNS`)로 두고, 3D 위치를 화면에 투영한 CSS px에 붙인다. **예외 하나 — 팀 팻말 글**(프로젝트 이름·`+N`·`+N팀`)은 3D 판 앞면의 `CanvasTexture`에 `fillText`로 그린다(2026-11-16).

## 배경

4단계까지 화면은 직접 그린 픽셀아트(PixiJS)였다. 사용자가 "실제 사무실처럼 고퀄리티"를 원해 저장소 밖 three.js 시제품(저폴리 디오라마, Kenney 가구)을 보고 3D로 가기로 했다(2026-11-15). 같은 시기 승인된 후속 둘 — 창에 사무실이 꽉 차게(여백 없음), 기본 창 크기가 OS 화면 배율과 무관하게 — 도 이 결정에 흡수했다. 자세한 내용은 [5단계 설계](../superpowers/specs/2026-11-15-stage-5-3d-office-design.md)와 [디자인 수정 설계](../superpowers/specs/2026-11-16-stage-5-design-fixes.md).

## 근거 (조사)

- **시제품으로 확인한 것**(설계 §1, 기준 자료는 `docs/superpowers/specs/2026-11-15-stage-5-3d-office/`): 깊이·그림자·조명으로 "사무실 미니어처" 느낌, 앉기·걷기 같은 동작을 에셋 클립으로 바로 씀, 창 크기에 꽉 차게 그려짐(4단계 뒤 지적된 여백 문제가 사라짐).
- **CSP 안에서 돈다**: 데스크톱 앱 CSP(`default-src 'self'`, `script-src`에 `unsafe-eval` 없음)를 풀지 않고, 5단계 첫 작업에서 CSP 헤더를 붙인 빌드 화면과 설치판으로 three 장면이 그려지는지 먼저 확인했다(위반 0). PixiJS 때 필요했던 `unsafe-eval` 전용 빌드 같은 우회가 없다.
- **새 의존성 점검**([보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기)): `three` 패키지에 `SKILL.md`가 없고 설치 스크립트(`preinstall`·`install`·`postinstall`)도 없다.
- **팻말 글 텍스처의 근거**(디자인 수정 설계 §2.1): DOM 오버레이는 늘 캔버스 위라, DOM 팻말 글을 말풍선 위에 두면 아래 구역의 기다림 말풍선·"!"을 덮고(impeccable 점검 P0), 아래에 두면 팻말 글이 가려진다. 3D 판에 그린 글은 깊이로 가려지고 DOM 말풍선을 덮을 수 없다. `fillText`는 글을 HTML로 해석하지 않고(S5), `CanvasTexture`는 URL을 만들지 않으며(CSP·S7), 글꼴은 시스템 글꼴이라 새 에셋이 아니다. 0단계의 "캔버스에 글자를 그리지 않는다"는 한글 비트맵 글꼴(11,172자) 때문이었는데, 2D 캔버스 `fillText`는 시스템 글꼴로 그려 그 문제가 없다.

## 결과

- 4단계 동작 규칙(논리 좌표 480×288·타일 16, 구역·자리·히스테리시스·쉬기·말풍선 순위·데모)은 바꾸지 않았다 — 논리 좌표를 바닥 평면(월드 1 = 1타일)으로 그대로 쓴다.
- 픽셀아트 렌더 경로(`pixi-renderer.ts`, 스프라이트 `sprites/**`, 텍스처 캐시·굽기 캐시, 그리기 순서 `scene-plan.ts`, 정수 배율 `scale.ts`)는 지웠다. 머리 위·역할 아이콘 그림만 DOM SVG로 계속 쓴다.
- three 렌더러 청크는 약 661kB(gzip 약 169kB, Vite 500kB 경고가 남음) — 첫 화면 번들과 따로 받는다.
- 측정(설치판): 디자인 수정 뒤 기본 창 CPU 2.44%·GPU 3D 5.94%, 최대화 CPU 2.54%·GPU 3D 13.69%, 최소화 0 근처([로드맵](../roadmap.md#5단계-측정2026-11-16)). 3단계(2D) 기본 창 CPU 약 1%보다는 높다.
