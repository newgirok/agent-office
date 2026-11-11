/**
 * Origin·Host 허용 목록 — 설계 §4.4 "경로"·보안 규칙 S2.
 *
 * DNS 리바인딩·다른 웹사이트의 엿보기를 막으려고, `Host`는 서버 자신의 주소(포트 포함),
 * `Origin`은 이 앱의 화면 주소(웹 포트)만 허용한다. `127.0.0.1`·`localhost` 둘 다 받는다.
 */

export function isAllowedHost(host: string | undefined, port: number): boolean {
  if (host === undefined) {
    return false;
  }
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

export function isAllowedOrigin(
  origin: string | undefined,
  webPort: number,
): boolean {
  if (origin === undefined) {
    return false;
  }
  return (
    origin === `http://127.0.0.1:${webPort}` ||
    origin === `http://localhost:${webPort}`
  );
}
