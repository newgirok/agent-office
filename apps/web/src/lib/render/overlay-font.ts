/**
 * 오버레이·팻말 텍스처 글꼴 — 8단계 설계 §5. 저장소에 번들한 `IBM Plex Sans KR`
 * (`styles/fonts.css`의 `@font-face`, Regular 400·SemiBold 600, KS X 1001 한글 2,350자 +
 * 라틴·기호 서브셋, SIL OFL 1.1 — 출처는 `docs/operations/asset-provenance.md`)을 맨 앞에
 * 둔다. 서브셋 밖 글자(드문 한글·이모지)와 글꼴 로드가 막혔을 때는 뒤의 시스템 글꼴로
 * 대체된다 — Segoe UI를 `system-ui`(맑은 고딕, 역슬래시를 ₩로 그림)보다 앞에 둬 라틴·기호는
 * Segoe UI로, 제목 띠 글꼴(Windows 지침의 Segoe UI Variable)과도 같아진다.
 */
export const OVERLAY_FONT_FAMILY =
  '"IBM Plex Sans KR", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
