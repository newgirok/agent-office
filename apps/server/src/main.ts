import { homedir } from "node:os";
import { readPorts } from "@agent-office/shared";
import { startServer } from "./server.ts";
import { agentOfficeHome, createTokenProvider } from "./token.ts";
import { pickReadToken } from "./read-token.ts";

const home = agentOfficeHome(process.env, homedir());
// F5: 토큰이 없으면(설치 전) 여기서 끝내지 않고 그대로 서버를 띄운다 — getToken이
// 값을 찾을 때까지 요청마다 다시 읽으므로, 서버를 먼저 켜고 나중에 hooks:install을
// 해도 재시작 없이 다음 요청부터 인식한다.
const getToken = createTokenProvider(home);
if (getToken() === null) {
  console.warn(
    "토큰이 없습니다 — pnpm hooks:install을 먼저 실행하세요. 그전까지 이벤트를 버립니다.",
  );
}

const ports = readPorts(process.env);

// 3단계 §3.4: `pnpm dev`가 실행마다 만든 읽기 토큰을 환경 변수로 넘긴다(Vite 프록시가 같은
// 값을 붙임). 없거나 모양(소문자 hex 64자)이 다르면 스스로 난수를 만든다 — 그러면 아무도
// 못 본다(안전한 쪽). 값은 로그에 쓰지 않는다(S4).
const { token: readToken, rejected } = pickReadToken(
  process.env.AGENT_OFFICE_READ_TOKEN,
);
if (rejected) {
  console.warn("읽기 토큰 환경 변수 모양이 달라 새로 만들었습니다");
}

startServer(ports.server, { getToken, webPorts: [ports.web], readToken })
  .then(({ host, port }) => {
    console.log(`server listening on http://${host}:${port}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  });
