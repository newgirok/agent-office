# 에셋 출처 대장

그림·3D 모델(캐릭터·가구)·소리·글꼴의 출처와 라이선스를 한곳에 모은다(4단계까지는 픽셀아트, 5단계부터 3D). 새 에셋은 **저장소에 넣기 전에** 여기 먼저 적는다(승인 필수 영역).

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
- LimeZu 팩 — CC0가 아니고 재배포가 금지라 저장소에 넣을 수 없다(Kenney(CC0)·직접 제작·생성형 AI 중 2단계 기획에서 고른다)

## 에셋마다

| 에셋 (경로) | 만든 방법 · 출처 | 라이선스 | 표기 의무 | 증빙 | 넣은 날 |
|---|---|---|---|---|---|
| `apps/web/src/lib/render/sprites/**/*.ts`(하위 `office/`·`character/` 포함 — 사무실·캐릭터 픽셀 배열) | 직접 제작(코드 속 픽셀 배열, Claude Code가 그림). **4단계까지 사용, 5단계에서 은퇴(코드는 이 단계에서 지움). 머리 위·역할 아이콘 그림은 DOM 아이콘으로 계속 씀(`lib/render/head-icon-art.ts`·`role-icon-art.ts`)** | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/web/src/lib/render/sprites`) | 2026-11-13 |
| `apps/desktop/src/main/tray-icons.ts`(트레이 아이콘 4상태 — 없음·일함·기다림·오류, 16·32px) | 직접 제작(코드 속 글자 배열, Claude Code가 그림. web sprite 형식을 참고해 트레이용으로 작게 다시 씀 — 2단계 에셋과 무관한 새 그림) | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/desktop/src/main/tray-icons.ts`) | 2026-11-14 |
| `apps/web/src/lib/render/sprites/character/role-icons.ts`·`rest-poses.ts`, `sprites/office/team-signs.ts`, `desks.ts`의 `chair-lead`(4단계 — 역할 아이콘 8개 7×7, 소파에 앉은 자세, 팻말 64×10, `+N팀` 판 22×12, 리드 의자 20×13) | 직접 제작(코드 속 픽셀 배열, Claude Code가 그림. 기존 팔레트만 씀). **4단계까지 사용, 5단계에서 은퇴(코드는 이 단계에서 지움). 머리 위·역할 아이콘 그림은 DOM 아이콘으로 계속 씀(`lib/render/head-icon-art.ts`·`role-icon-art.ts`)** | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/web/src/lib/render/sprites`) | 2026-11-14 |
| `apps/web/src/assets/office-3d/furniture/**`(5단계 3D 가구 GLB 31개 + 동봉 `License.txt`) | Kenney **Furniture Kit 2.0**(https://kenney.nl/assets/furniture-kit — 공식 페이지 Download(기부 없이 계속)로 받은 `kenney_furniture-kit.zip`의 `Models/GLTF format/*.glb`). 쓰는 모델만 골라 넣고 이름만 kebab-case로 바꿈(예 `chairDesk.glb` → `chair-desk.glb`). 파일 내용은 그대로. 8단계(90년대 사무실)부터 `asset-manifest.ts`가 읽는 것은 **31개 중 17개**(`bookcase-closed-wide`·`cardboard-box-closed`·`cardboard-box-open`·`chair-cushion`·`chair-desk`·`kitchen-bar`·`kitchen-coffee-machine`·`lounge-sofa`·`potted-plant`·`rug-rectangle`·`rug-round`·`table-coffee`·`table`·`trashcan`·`wall-doorway`·`wall-window`·`wall`)이고, 재질 색만 화면이 다시 칠한다(`furniture-palette.ts` — 파일은 그대로). **쓰지 않는 14개**는 파일만 남아 있다 — `bookcase-open`·`desk`·`laptop`(8단계 코드 도형으로 바꿈), `computer-screen`·`computer-keyboard`(6단계 노트북으로 바꿈), `books`·`coat-rack-standing`·`kitchen-cabinet`·`lamp-round-floor`·`lamp-square-table`·`lounge-chair`·`plant-small-1`·`plant-small-2`·`side-table`(읽기만 하고 놓지 않던 것). import가 없어 번들에 들어가지 않는다(`asset-files.test.ts`의 `KEPT_UNUSED`). 지울지는 [남은 일](../roadmap.md#8단계에서-남은-것) | CC0 1.0(동봉 `apps/web/src/assets/office-3d/furniture/License.txt`) | 없음 | 동봉 라이선스 파일 + 받은 날 2026-11-15 | 2026-11-16 |
| `apps/web/src/assets/office-3d/characters/**`(5단계 3D 사람 캐릭터 GLB 13개 `character-female-a`~`f`·`character-male-a`~`g`, 같이 쓰는 텍스처 `colormap.png`, 동봉 `License.txt`) | Kenney **Mini Characters 2.0**(https://kenney.nl/assets/mini-characters — 공식 페이지 Download(기부 없이 계속)로 받은 `kenney_mini-characters.zip`의 `Models/GLB format/`). 사람 캐릭터만 골라 넣음, 파일 이름·내용 그대로(형태·색·클립 변경 없음). GLB가 가리키는 `Textures/colormap.png`는 같은 폴더의 `colormap.png`로 두고 로더가 파일 이름으로 찾음 | CC0 1.0(동봉 `apps/web/src/assets/office-3d/characters/License.txt`) | 없음 | 동봉 라이선스 파일 + 받은 날 2026-11-15 | 2026-11-16 |
| `apps/web/src/assets/fonts/ibm-plex-sans-kr-regular.woff2`·`ibm-plex-sans-kr-semibold.woff2` + 동봉 `OFL.txt`(8단계 — 이름표·말풍선·기록 창·글 목록·3D 팻말 텍스처 글꼴. 앱 모드 제목 띠는 쓰지 않음 — 창 테두리라 Windows 제목 표시줄 지침대로 Segoe UI Variable) | **IBM Plex Sans KR 1.1.0**(공식 IBM `plex` 저장소 릴리스 태그 `@ibm/plex-sans-kr@1.1.0`, https://github.com/IBM/plex/releases/tag/%40ibm%2Fplex-sans-kr%401.1.0 — 받은 파일 `https://github.com/IBM/plex/releases/download/%40ibm/plex-sans-kr%401.1.0/ibm-plex-sans-kr.zip`, 받은 날 2026-11-18, zip SHA-256 `9837800c8e5aedf4123775e1d767afa482c983321bd2fc606c985f405d24562e`). zip 속 공식 완성본 `ibm-plex-sans-kr/fonts/complete/woff2/hinted/IBMPlexSansKR-Regular.woff2`·`IBMPlexSansKR-SemiBold.woff2`(IBM이 zip의 `css/*.css`에서 가리키는 hinted 판)를 **수정 없이 그대로** 씀 — 서브셋·글꼴 이름 바꾸기·다시 압축 없음, 파일 이름만 kebab-case로 바꿈(내용은 zip 항목과 바이트까지 같음). 그래서 OFL의 Modified Version이 아니고 예약 글꼴 이름("Plex")을 그대로 써도 된다. 파일 SHA-256(zip 항목과 같음): Regular `055a35664c3c3965161c92292504c5633ba9604ec904edc1ed799bf2a436276d`(438,540 B = 428.3 KiB), SemiBold `5ad7db28ba74d59fe14c260205c62ddb701320f4f098d8a45ef2757bebc29666`(434,484 B = 424.3 KiB), 합계 852.6 KiB(상한 1.5 MB 이하, `asset-files.test.ts`가 해시·크기를 본다). 담긴 글자(두 파일 같음, fontTools로 cmap 확인): 코드 포인트 12,183개 — 한글 음절 11,172자 전부(U+AC00–D7A3), 호환 자모 94자, 기본 라틴 95자, 라틴-1(U+00A0–00FF)은 96자 중 21자(가운뎃점·×·÷ 등 — 악센트 글자는 없음), em dash·말줄임표 포함, 한자 없음. 없는 글자(악센트 라틴·한자·이모지 등)는 `font-family` 뒤 시스템 글꼴로 대체(`overlay-font.ts` `OVERLAY_FONT_FAMILY`) | SIL OFL 1.1, Reserved Font Name "Plex"(동봉 `apps/web/src/assets/fonts/OFL.txt`, zip의 `LICENSE.txt` 그대로, SHA-256 `7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da`) | 없음(OFL은 저장소에 라이선스 전문을 같이 두면 됨. 예약 글꼴 이름 조건은 수정본에만 걸리므로 — 파일을 고치게 되면 이름을 바꿔야 한다) | 동봉 라이선스 파일 + 받은 날 2026-11-18 | 2026-11-18 |

같이 쓰던 팔레트(`sprites/palette.ts`, 28색 — 노랑 `J` 기다림 전용으로 추가)는 4단계까지 썼고 5단계에서 `sprites/`와 함께 지웠다. DOM 아이콘 그림이 쓰는 글자의 색만 `head-icon-art.ts` 색 표로 옮겼다(상태색 글자는 오버레이 CSS 상태색과 같은 값).

3D 에셋 폴더의 동봉 라이선스 파일 이름 `License.txt`는 kebab-case 규칙의 **예외**다 — 받은 zip의 원본 이름 그대로 두어 원본 파일과 대조(증빙)할 수 있게 한다. 가구 GLB는 이름만 kebab-case로 바꿨다(내용 그대로). 글꼴 폴더의 `OFL.txt`도 예외다 — zip의 `LICENSE.txt`를 OFL 관례 이름으로 바꿨고 내용은 그대로다(위 SHA-256으로 대조).

5단계에서 코드로 만든 도형·무늬는 그림 파일이 아니라 따로 줄을 두지 않는다 — 구역 깔개(`zone-rugs.ts`)·팻말·`+N팀` 판(`signs.ts`)·북쪽 벽 물건(게시판·시계·우편함, `wall-boards.ts`), 발밑 블롭(`character-parts.ts`). 5단계 바닥 판자 무늬(`render3d/room.ts`)는 8단계에 카펫으로 바뀌었다. 8단계 코드 도형도 같다 — 카펫 타일 무늬(`room-floor.ts` 캔버스)·벽 단면(`room-walls.ts`), 문짝 책상·CRT·본체·키보드·팀장 의자·칸막이·파일 캐비닛·냉온수기·바퀴 달린 화이트보드(`retro-desks.ts`·`retro-chair.ts`·`retro-props.ts` — 회의실 벽 화이트보드는 이것으로 바뀜), 역할 모자(`role-hat-shapes.ts`). 9단계에 구역 깔개(`zone-rugs.ts`)와 옛 팻말 모양은 지웠고, 앞 칸막이 명판·`+N` 카드·`+N팀` 판은 코드 상자(`signs.ts`의 `slab`, `sign-plate.ts`)와 캔버스 글이다 — 새 에셋 없음. 팻말 글·이름표·말풍선 글꼴은 8단계부터 위 IBM Plex Sans KR 공식 파일을 쓴다(그 전까지는 시스템 글꼴뿐이었다. 앱 모드 제목 띠는 계속 시스템 글꼴 Segoe UI Variable).

4단계 앱 모드 제목 표시줄 아이콘(`apps/web/src/features/office/app-title-bar.tsx`)은 새 그림이 아니다 — 트레이 아이콘 "none"(빈 책상, `apps/desktop/src/main/tray-icons.ts`)의 픽셀 배열을 16×16 그대로 복사해 썼다.
