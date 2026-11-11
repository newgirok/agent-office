import { homedir } from "node:os";
import { readPorts } from "@agent-office/shared";
import { startServer } from "./server.ts";
import { agentOfficeHome, readToken } from "./token.ts";

const home = agentOfficeHome(process.env, homedir());
const token = readToken(home);
if (token === null) {
  console.warn(
    "토큰이 없습니다 — pnpm hooks:install을 먼저 실행하세요. 그전까지 이벤트를 버립니다.",
  );
}

const ports = readPorts(process.env);

startServer(ports.server, { token, webPort: ports.web })
  .then(({ host, port }) => {
    console.log(`server listening on http://${host}:${port}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  });
