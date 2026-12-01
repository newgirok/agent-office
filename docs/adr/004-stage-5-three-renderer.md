# ADR 004: 렌더러 — three.js r187 저폴리 디오라마

**상태:** Accepted

## 결정

- **렌더러**: `three@^0.187.0`(r187, web dependencies) + `@types/three`(devDependencies). 사무실은 직교 카메라로 내려다보는 저폴리 아이소메트릭 디오라마(빛 셋)이고, 창 크기가 바뀌면 방과 말풍선·이름표 자리가 드는 가장 큰 배율로 꽉 채운다(레터박스 띠 없음). 모습·배치는 [프론트엔드 규칙](../frontend/conventions.md).
- **렌더러 경계**: `three`·`three/addons/*`는 `apps/web/src/lib/render3d/` 안에서만 import한다. `lib/render/`(감독·팀 배정·쉬기·말풍선 배치·투영 계산)는 렌더러를 모른다. 화면은 `render3d/three-renderer.ts`를 동적 `import()`로만 부른다(별도 청크). ESLint `no-restricted-imports`로 막는다.
- **에셋**: CC0만 — Kenney Furniture Kit 2.0(가구 일부)·Kenney Mini Characters 2.0(사람 캐릭터 13명, 같은 골격의 클립). 그 밖의 가구·판은 코드 도형이다. 같은 출처 파일로만 읽는다(`data:`·`blob:`·외부 URI 없음, Draco·Meshopt·Basis 압축 없음). 출처는 [에셋 대장](../operations/asset-provenance.md).
- **가볍게**: 30fps 상한, 숨김이면 그리기 멈춤, 반복 가구는 인스턴싱·한 번 쓰는 가구는 합치기, 정적 그림자는 굽기(캐릭터는 발밑 블롭), 픽셀 비율 상한 2 + 그리는 픽셀 예산.
- **글은 DOM**: 말풍선·이름표·아이콘은 DOM 오버레이(`textContent`·SVG `createElementNS`)로 두고, 3D 위치를 화면에 투영한 CSS px에 붙인다. **예외 — 팀 명판·`+N` 카드·`+N팀` 판 글**은 3D 판 앞면의 `CanvasTexture`에 `fillText`로 그린다.

## 배경

사용자가 "실제 사무실처럼 고퀄리티"를 원해, 깊이·그림자·조명이 있는 3D 디오라마로 사무실을 그린다. 창에 사무실이 꽉 차게(여백 없음), 기본 창 크기가 OS 화면 배율과 무관하게 보이는 것도 이 렌더러로 맞춘다.

## 근거 (조사)

- **시제품으로 확인한 것**: 깊이·그림자·조명으로 "사무실 미니어처" 느낌, 앉기·걷기 같은 동작을 에셋 클립으로 바로 씀, 창 크기에 꽉 차게 그려짐.
- **CSP 안에서 돈다**: 데스크톱 앱 CSP(`default-src 'self'`, `unsafe-eval` 없음)를 풀지 않고 three 장면이 그려진다(CSP 헤더를 붙인 빌드 화면과 설치판에서 위반 0).
- **새 의존성 점검**([보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기)): `three` 패키지에 `SKILL.md`가 없고 설치 스크립트(`preinstall`·`install`·`postinstall`)도 없다.
- **명판 글을 텍스처로 그리는 근거**: DOM 오버레이는 늘 캔버스 위라, 판 글을 DOM으로 두면 아래 구역의 기다림 말풍선·"!"을 덮거나 말풍선에 가려진다. 3D 판에 그린 글은 깊이로 가려지고 DOM 말풍선을 덮을 수 없다. `fillText`는 글을 HTML로 해석하지 않고(S5), `CanvasTexture`는 URL을 만들지 않으며(`toDataURL`·`toBlob` 없음 — CSP·S7), 글꼴은 오버레이와 같은 번들 글꼴(IBM Plex Sans KR, [에셋 대장](../operations/asset-provenance.md))이다.

## 결과

- 동작 규칙(논리 좌표 480×288·타일 16, 구역·자리·히스테리시스·쉬기·말풍선 순위·데모)은 렌더러와 따로다 — 논리 좌표를 바닥 평면(월드 1 = 1타일)으로 그대로 쓴다.
- 머리 위·역할 아이콘은 코드 속 그림 배열을 DOM SVG로 그린다.
- three 렌더러 청크는 첫 화면 번들과 따로 받는다.
- 측정은 [로드맵](../roadmap.md)에 둔다.
