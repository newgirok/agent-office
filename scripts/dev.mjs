// `pnpm dev` 진입점 — 3단계 설계 §3.4.
//
// 실행마다 읽기 토큰(32바이트 hex)을 만들어 `AGENT_OFFICE_READ_TOKEN` 환경 변수로
// `pnpm exec turbo run dev`에 넘긴다(서버는 그 값을 `/ws` 토큰으로, Vite 프록시는 같은
// 값을 프록시 요청에 붙인다). 디스크에 쓰지 않고, 이 프로세스가 끝나면 사라진다.
// 토큰 값은 어디에도 출력하지 않는다(S4).

import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";

const readToken = randomBytes(32).toString("hex");

// shell: true에 args 배열을 같이 주면 Node가 인자를 이어붙이기만 하고 가리지 않는다고
// 경고한다(DEP0190) — 명령 전체를 문자열 하나로 줘서 피한다. 인자는 고정 문자열뿐이라
// 안전하다(사용자 입력 없음).
const child = spawn("pnpm exec turbo run dev", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, AGENT_OFFICE_READ_TOKEN: readToken },
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on("exit", (code, signal) => {
  if (signal !== null) {
    process.kill(process.pid, signal);
    return;
  }
  process.exitCode = code ?? 1;
});
