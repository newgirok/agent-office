/**
 * 화면이 붙을 같은 출처 `/ws` 주소 — 3단계 설계 §3.4.
 *
 * 개발 모드(Vite 프록시)·앱 모드(Electron, Task 7) 모두 같은 출처의 `/ws`에 붙는다.
 * 브리지(`window.agentOffice`)가 있으면(앱 모드) `readToken()` 값을 쿼리 `token`으로
 * 붙인다 — 없으면(개발 모드 브라우저) 서버·Vite 프록시가 대신 토큰을 안다.
 */

export function wsUrl(
  location: Pick<Location, "protocol" | "host">,
  bridge: AgentOfficeBridge | undefined,
): string {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  const base = `${scheme}//${location.host}/ws`;
  if (bridge === undefined) {
    return base;
  }
  // readToken()이 예외를 던져도(예: preload 통신 실패) 모듈 로드에서 화면이 죽지
  // 않게 토큰 없는 URL로 돌아간다 — 서버가 403으로 닫아 "연결 끊김"만 보인다.
  let token: string;
  try {
    token = bridge.readToken();
  } catch {
    return base;
  }
  return `${base}?token=${encodeURIComponent(token)}`;
}
