# 에셋 출처 대장

픽셀아트(캐릭터·타일·가구)·소리·글꼴의 출처와 라이선스를 한곳에 모은다. 새 에셋은 **저장소에 넣기 전에** 여기 먼저 적는다(승인 필수 영역).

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
| `apps/web/src/lib/render/sprites/**/*.ts`(하위 `office/`·`character/` 포함 — 사무실·캐릭터 픽셀 배열) | 직접 제작(코드 속 픽셀 배열, Claude Code가 그림) | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/web/src/lib/render/sprites`) | 2026-11-13 |
| `apps/desktop/src/main/tray-icons.ts`(트레이 아이콘 4상태 — 없음·일함·기다림·오류, 16·32px) | 직접 제작(코드 속 글자 배열, Claude Code가 그림. web sprite 형식을 참고해 트레이용으로 작게 다시 씀 — 2단계 에셋과 무관한 새 그림) | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/desktop/src/main/tray-icons.ts`) | 2026-11-14 |
| `apps/web/src/lib/render/sprites/character/role-icons.ts`·`rest-poses.ts`, `sprites/office/team-signs.ts`, `desks.ts`의 `chair-lead`(4단계 — 역할 아이콘 8개 7×7, 소파에 앉은 자세, 팻말 64×10, `+N팀` 판 22×12, 리드 의자 20×13) | 직접 제작(코드 속 픽셀 배열, Claude Code가 그림. 기존 팔레트만 씀) | 저장소 라이선스와 같음 | 없음 | 커밋 해시(`git log -- apps/web/src/lib/render/sprites`) | 2026-11-14 |

같이 쓰는 팔레트(`sprites/palette.ts`)는 28색(32색 이하 — 노랑 `J` 기다림 전용으로 추가).

4단계 앱 모드 제목 표시줄 아이콘(`apps/web/src/features/office/app-title-bar.tsx`)은 새 그림이 아니다 — 트레이 아이콘 "none"(빈 책상, `apps/desktop/src/main/tray-icons.ts`)의 픽셀 배열을 16×16 그대로 복사해 썼다.
