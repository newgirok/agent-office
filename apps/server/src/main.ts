import { homedir } from "node:os";
import { readPorts } from "@agent-office/shared";
import { startServer } from "./server.ts";
import { agentOfficeHome, createTokenProvider } from "./token.ts";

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

startServer(ports.server, { getToken, webPort: ports.web })
  .then(({ host, port }) => {
    console.log(`server listening on http://${host}:${port}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  });
