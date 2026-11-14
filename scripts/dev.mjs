// `pnpm dev` 진입점 — 3단계 설계 §3.4.
//
// 실행마다 읽기 토큰(32바이트 hex)을 만들어 `AGENT_OFFICE_READ_TOKEN` 환경 변수로
// `pnpm exec turbo run dev`에 넘긴다(서버는 그 값을 `/ws` 토큰으로, Vite 프록시는 같은
// 값을 프록시 요청에 붙인다). 디스크에 쓰지 않고, 이 프로세스가 끝나면 사라진다.
// 토큰 값은 어디에도 출력하지 않는다(S4).

import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { windowsKillTreeCommand } from "./kill-tree.mjs";

const readToken = randomBytes(32).toString("hex");

// Windows에서 "pnpm"은 .cmd라 shell 없이는 못 띄운다(ENOENT) — shell: true가 필요하다.
// shell: true에 args 배열을 같이 주면 Node가 인자를 이어붙이기만 하고 가리지 않는다고
// 경고한다(DEP0190) — 명령 전체를 문자열 하나로 줘서 피한다. 인자는 고정 문자열뿐이라
// 안전하다(사용자 입력 없음).
const child = spawn("pnpm exec turbo run dev", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, AGENT_OFFICE_READ_TOKEN: readToken },
});

// Windows: child.kill(signal)은 shell:true의 직접 자식(cmd.exe)만 끝내고,
// pnpm→turbo→vite/서버로 이어지는 손자 프로세스는 남아 포트를 계속 쥔다.
// taskkill /t /f로 트리 전체를 강제 종료한다. 그 밖 플랫폼은 신호를 그대로 전달한다.
function stopChild(signal) {
  if (process.platform === "win32" && child.pid !== undefined) {
    const { command, args } = windowsKillTreeCommand(child.pid);
    spawnSync(command, args, { stdio: "ignore" });
    return;
  }
  child.kill(signal);
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopChild(signal);
  });
}

child.on("exit", (code, signal) => {
  if (signal !== null) {
    process.kill(process.pid, signal);
    return;
  }
  process.exitCode = code ?? 1;
});
