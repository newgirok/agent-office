/**
 * 창 보안 설정 — 3단계 설계 §3.2(Electron 공식 보안 체크리스트).
 *
 * 창은 앱 안 서버가 내보내는 `http://127.0.0.1:<port>/`만 연다(§3.3). 이 주소인지는
 * 이동 막기(`will-navigate`)·새 창 막기·IPC 보낸 프레임 확인에 쓴다.
 */

import { DEFAULT_PORTS, HOST } from "@agent-office/shared";

/** 포트는 4280 고정 — 설치기가 `server.json`에 적은 값을 hook이 쓴다(§3.3). */
export const APP_PORT = DEFAULT_PORTS.server;

export const APP_URL = `http://${HOST}:${APP_PORT}/`;

/** 모든 창에 같은 값. preload 경로는 접착(`window.ts`)에서 더한다. */
export const WEB_PREFERENCES = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  // 맞춤법 검사기는 켜질 때 사전(.bdic)을 바깥(redirector.gvt1.com)에서 받는다(S7).
  spellcheck: false,
} as const;

/**
 * `url`이 앱 주소(`http://127.0.0.1:<port>/`로 시작)인지. 문자열 앞부분을 그대로 비교한다
 * — 포트 뒤가 반드시 `/`여야 해서 `:4280.evil.com`·`:4280@evil.com`·`:42800`은 걸러진다.
 */
export function isAppUrl(url: string, port: number): boolean {
  return url.startsWith(`http://${HOST}:${port}/`);
}

/**
 * 설계 §3.2 문자열. 서버 응답 헤더가 아니라 `session.webRequest.onHeadersReceived`로
 * 붙인다(브라우저로 여는 개발 화면에는 영향 없음). 인라인 스크립트는 허용하지 않는다.
 * `base-uri`·`form-action`은 설계 문자열보다 엄격하게 더했다(화면은 둘 다 안 씀).
 */
export const CSP = [
  "default-src 'self'",
  `connect-src 'self' ws://${HOST}:${APP_PORT}`,
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/**
 * 원격 디버깅(CDP) 스위치가 있는지 — 있으면 다른 프로그램이 렌더러에서 `readToken()`을
 * 부를 수 있다. 설치판은 이때 창·서버를 만들기 전에 끝낸다.
 */
export function isRemoteDebuggingRequested(
  hasSwitch: (name: string) => boolean,
): boolean {
  return (
    hasSwitch("remote-debugging-port") || hasSwitch("remote-debugging-pipe")
  );
}
