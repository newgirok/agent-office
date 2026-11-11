# 프론트엔드 개발 컨벤션

화면 기술(프레임워크·렌더러)은 0단계에서 정한다([ADR 001](../adr/001-local-only-hook-events.md#0단계에서-정할-것)). 아래는 기술과 관계없이 지키는 규칙이다.

---

## 구조

- 라우트(페이지) 파일과 화면 코드를 나눈다. 화면별 코드는 `features/<화면>/`, 여러 화면이 같이 쓰는 UI는 `components/`, 로직은 `lib/`(렌더러는 `lib/render/`)에 둔다.
- 화면끼리는 서로 가져다 쓰지 않는다. 둘 이상이 쓰면 `components/`나 `lib/`로 옮긴다.
- 파일·폴더 이름은 kebab-case(`office-scene.ts`), 컴포넌트·타입 이름은 PascalCase(`OfficeScene`).
- 이벤트 타입은 `packages/shared`에서만 가져온다. 화면에서 이벤트 모양을 따로 정의하지 않는다.

## 상태

| 유형 | 위치 |
|---|---|
| 에이전트 목록·상태·말풍선 글 | WebSocket 메시지 → `lib/office/` 스토어 → 화면은 `useSyncExternalStore`로 필요한 값만 |
| 캐릭터 위치·걷기·애니메이션 프레임 | 렌더 루프가 직접 갖는다 |
| 패널 열림 같은 잠깐 상태 | `useState` |

금지:
- 캐릭터 위치·애니메이션 프레임을 React state에 두지 않는다. 매 프레임 바뀌는 값이 화면 전체를 다시 그리게 한다.
- 전역 상태 라이브러리(Redux·Zustand 등)는 사용자 승인 뒤에만.

## 픽셀아트 렌더링

- 그림을 키울 때 흐려지지 않게 한다 — 캔버스 `imageSmoothingEnabled = false`, CSS `image-rendering: pixelated`.
- 확대는 정수 배율로만 한다(1×·2×·3×…). 화면 크기에 맞출 때도 정수 배율 중 가장 큰 것을 고른다.
- 캐릭터·물건의 좌표는 정수 픽셀로 반올림해 그린다(번짐 방지).
- 렌더 루프는 하나만 둔다(`requestAnimationFrame`). 탭이 안 보이면 멈춘다.
- 스프라이트 시트·타일 크기는 0단계에서 하나로 정해 여기에 적는다.

## 말풍선

- **텍스트로만 그린다** — DOM이면 `textContent`, 캔버스면 `fillText`. `innerHTML`·`dangerouslySetInnerHTML` 금지([보안 S5](../security/local-data.md#s5-화면에-그리기)).
- 비밀값 가리기는 서버가 한다. 화면은 받은 글을 그대로(길이만 줄여) 그린다.

## 바깥 자원

- 글꼴·그림·스크립트는 저장소에 넣고 번들한다. 외부 CDN·분석 스크립트 금지([보안 S7](../security/local-data.md#s7-바깥으로-보내지-않기)).
- 새 에셋은 [에셋 출처 대장](../operations/asset-provenance.md)에 먼저 적는다. example-repo 저장소의 에셋은 쓰지 않는다.

## 코드

- TypeScript strict, `any` 금지.
