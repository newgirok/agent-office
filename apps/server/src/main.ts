import { readPorts } from "@dumb-dumb-agent-office/shared";
import { startServer } from "./server.ts";

startServer(readPorts(process.env).server)
  .then(({ host, port }) => {
    console.log(`server listening on http://${host}:${port}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  });
