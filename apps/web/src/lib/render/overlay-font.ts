/**
 * 오버레이·팻말 텍스처 글꼴 — 설계 §2.7. 한국어 Windows의 `system-ui`(맑은 고딕)는
 * 역슬래시를 ₩로 그린다. Segoe UI를 앞에 두면 라틴·기호는 Segoe UI, 한글은 글꼴 대체로
 * 맑은 고딕 — 제목 띠 글꼴(Windows 지침의 Segoe UI Variable)과도 같아진다. 시스템 글꼴
 * 이름만(새 글꼴 파일 없음).
 */
export const OVERLAY_FONT_FAMILY =
  '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
