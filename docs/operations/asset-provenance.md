# 에셋 출처 대장

그림·3D 모델(캐릭터·가구)·소리·글꼴의 출처와 라이선스를 한곳에 모은다. 새 에셋은 **저장소에 넣기 전에** 여기 먼저 적는다(승인 필수 영역).

## 넣어도 되는 것

- 직접 만든 것
- **CC0** 또는 상업 이용·수정이 허락된 라이선스 — 출처 표기 의무가 있으면 표기 방법까지 적는다
- 유료 팩 — 라이선스 문서에서 "수정 허용·앱에 포함 허용"을 확인하고 구매 증빙 번호를 적는다(원본 영수증은 저장소 밖)
- 생성형 AI로 만든 것 — 그 도구의 플랜이 결과물 이용을 허락하는지 확인하고, 도구·플랜·날짜를 적는다

## 넣으면 안 되는 것

- **example-repo 저장소의 에셋**
- 라이선스가 적혀 있지 않은 그림(검색해서 찾은 그림, 게임 스크린숏에서 잘라 낸 것)
- 다른 게임·작품의 캐릭터를 따라 그린 것
- 생성형 AI에 남의 그림을 넣어 만든 것
- Anthropic의 Clawd 캐릭터, 다른 작품의 팬아트(지식재산권)
- LimeZu 팩 — CC0가 아니고 재배포가 금지라 저장소에 넣을 수 없다

## 에셋마다

| 에셋 (경로) | 만든 방법 · 출처 | 라이선스 | 표기 의무 | 증빙 |
|---|---|---|---|---|
| `apps/web/src/lib/render/head-icon-art.ts`·`role-icon-art.ts`(머리 위 아이콘 6종·역할 아이콘 8종 — DOM SVG로 그림) | 직접 제작(코드 속 글자 배열, Claude Code가 그림). 글자 → 색 표는 `head-icon-art.ts`에 있고, 상태색 글자(기다림·막힘·끝남)는 오버레이 CSS 상태색과 같은 값 | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- <경로>`) |
| `apps/desktop/src/main/tray-icons.ts`(트레이 아이콘 4상태 — 없음·일함·기다림·오류, 16px 그림을 2배로 키워 32px) | 직접 제작(코드 속 글자 배열, Claude Code가 그림) | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/desktop/src/main/tray-icons.ts`) |
| `apps/web/src/assets/office-3d/furniture/**`(3D 가구 GLB 31개 + 동봉 `License.txt`) | Kenney **Furniture Kit 2.0**(https://kenney.nl/assets/furniture-kit — 공식 페이지 Download로 받은 `kenney_furniture-kit.zip`의 `Models/GLTF format/*.glb`). 쓰는 모델만 골라 넣고 이름만 kebab-case로 바꿈(예 `chairDesk.glb` → `chair-desk.glb`), 파일 내용은 그대로. `asset-manifest.ts`가 읽는 것은 **31개 중 17개**(`bookcase-closed-wide`·`cardboard-box-closed`·`cardboard-box-open`·`chair-cushion`·`chair-desk`·`kitchen-bar`·`kitchen-coffee-machine`·`lounge-sofa`·`potted-plant`·`rug-rectangle`·`rug-round`·`table-coffee`·`table`·`trashcan`·`wall-doorway`·`wall-window`·`wall`)이고, 재질 색만 화면이 다시 칠한다(`furniture-palette.ts` — 파일은 그대로). 나머지 **14개**(`bookcase-open`·`books`·`coat-rack-standing`·`computer-keyboard`·`computer-screen`·`desk`·`kitchen-cabinet`·`lamp-round-floor`·`lamp-square-table`·`laptop`·`lounge-chair`·`plant-small-1`·`plant-small-2`·`side-table`)는 파일만 있고 import가 없어 번들에 들어가지 않는다(`asset-files.test.ts`의 `KEPT_UNUSED`) | CC0 1.0(동봉 `apps/web/src/assets/office-3d/furniture/License.txt`) | 없음 | 동봉 라이선스 파일 + 받은 날 2026-11-15 |
| `apps/web/src/assets/office-3d/characters/**`(3D 사람 캐릭터 GLB 13개 `character-female-a`~`f`·`character-male-a`~`g`, 같이 쓰는 텍스처 `colormap.png`, 동봉 `License.txt`) | Kenney **Mini Characters 2.0**(https://kenney.nl/assets/mini-characters — 공식 페이지 Download로 받은 `kenney_mini-characters.zip`의 `Models/GLB format/`). 사람 캐릭터만 골라 넣음, 파일 이름·내용 그대로(형태·색·클립 변경 없음). GLB가 가리키는 `Textures/colormap.png`는 같은 폴더의 `colormap.png`로 두고 로더가 파일 이름으로 찾음 | CC0 1.0(동봉 `apps/web/src/assets/office-3d/characters/License.txt`) | 없음 | 동봉 라이선스 파일 + 받은 날 2026-11-15 |
| `apps/web/src/assets/fonts/ibm-plex-sans-kr-regular.woff2`·`ibm-plex-sans-kr-semibold.woff2` + 동봉 `OFL.txt`(이름표·말풍선·기록 창·글 목록·3D 명판 텍스처 글꼴. 앱 모드 제목 띠는 쓰지 않음 — 창 테두리라 Windows 제목 표시줄 지침대로 Segoe UI Variable) | **IBM Plex Sans KR 1.1.0**(공식 IBM `plex` 저장소 릴리스 태그 `@ibm/plex-sans-kr@1.1.0`, https://github.com/IBM/plex/releases/tag/%40ibm%2Fplex-sans-kr%401.1.0 — 받은 파일 `https://github.com/IBM/plex/releases/download/%40ibm/plex-sans-kr%401.1.0/ibm-plex-sans-kr.zip`, zip SHA-256 `9837800c8e5aedf4123775e1d767afa482c983321bd2fc606c985f405d24562e`). zip 속 공식 완성본 `ibm-plex-sans-kr/fonts/complete/woff2/hinted/IBMPlexSansKR-Regular.woff2`·`IBMPlexSansKR-SemiBold.woff2`를 **수정 없이 그대로** 씀 — 서브셋·글꼴 이름 바꾸기·다시 압축 없음, 파일 이름만 kebab-case로 바꿈. 그래서 OFL의 Modified Version이 아니고 예약 글꼴 이름("Plex")을 그대로 써도 된다. 파일 SHA-256(zip 항목과 같음): Regular `055a35664c3c3965161c92292504c5633ba9604ec904edc1ed799bf2a436276d`(438,540 B), SemiBold `5ad7db28ba74d59fe14c260205c62ddb701320f4f098d8a45ef2757bebc29666`(434,484 B), 합계 852.6 KiB(상한 1.5 MB, `assets/fonts/asset-files.test.ts`가 해시·크기를 본다). 담긴 글자(두 파일 같음): 코드 포인트 12,183개 — 한글 음절 11,172자 전부(U+AC00–D7A3), 호환 자모 94자, 기본 라틴 95자, 라틴-1은 96자 중 21자(가운뎃점·×·÷ 등 — 악센트 글자는 없음), em dash·말줄임표 포함, 한자 없음. 없는 글자는 `font-family` 뒤 시스템 글꼴로 대체(`overlay-font.ts` `OVERLAY_FONT_FAMILY`) | SIL OFL 1.1, Reserved Font Name "Plex"(동봉 `apps/web/src/assets/fonts/OFL.txt`, zip의 `LICENSE.txt` 내용 그대로. zip 원본(CRLF) SHA-256 `7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da` — 저장소는 `.gitattributes`의 `eol=lf`로 LF로 두어 저장소 파일 SHA-256은 `37784b44044a4ffd9256702b7c0982c37e5c8887ba90c6dca0479aea93dc898d`, 줄 끝을 CRLF로 바꾸면 zip 원본과 같다) | 없음(OFL은 저장소에 라이선스 전문을 같이 두면 됨. 예약 글꼴 이름 조건은 수정본에만 걸리므로 — 파일을 고치게 되면 이름을 바꿔야 한다) | 동봉 라이선스 파일 + 받은 날 2026-11-18 |

동봉 라이선스 파일 이름 `License.txt`(3D 에셋 폴더)는 kebab-case 규칙의 **예외**다 — 받은 zip의 원본 이름 그대로 두어 원본 파일과 대조(증빙)할 수 있게 한다. 글꼴 폴더의 `OFL.txt`도 예외다 — zip의 `LICENSE.txt`를 OFL 관례 이름으로 바꿨고 내용은 그대로다(위 SHA-256으로 대조).

코드로 만든 도형·무늬는 그림 파일이 아니라 따로 줄을 두지 않는다 — 카펫 타일 무늬(`room-floor.ts` 캔버스)·벽 단면(`room-walls.ts`), 문짝 책상·CRT·본체·키보드(`retro-desks.ts`), 팀장 의자(`retro-chair.ts`), 칸막이·파일 캐비닛·냉온수기·바퀴 달린 화이트보드(`retro-props.ts`), 북쪽 벽 물건(게시판·시계·우편함, `wall-boards.ts`), 역할 모자(`role-hat-shapes.ts`), 명판·`+N` 카드·`+N팀` 판(`signs.ts`의 상자, `sign-plate.ts`, 글은 캔버스), 발밑 블롭 그림자(`character-parts.ts`). 모두 `apps/web/src/lib/render3d/`에 있다.

앱 모드 제목 표시줄 아이콘(`apps/web/src/features/office/app-title-bar.tsx`)은 새 그림이 아니다 — 트레이 아이콘 "none"(빈 책상, `apps/desktop/src/main/tray-icons.ts`)의 글자 배열을 16×16 그대로 복사해 썼다(desktop 코드를 web 번들에 넣지 않으려고).
