import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { HOST } from "@dumb-dumb-agent-office/shared";

export interface RunningServer {
  readonly host: string;
  readonly port: number;
  close(): Promise<void>;
}

export function startServer(port: number): Promise<RunningServer> {
  return new Promise((resolve, reject) => {
    const app = new Hono();

    const server = serve(
      {
        fetch: app.fetch,
        hostname: HOST,
        port,
      },
      (info) => {
        resolve({
          host: info.address,
          port: info.port,
          close: () =>
            new Promise((closeResolve) => {
              server.close(() => closeResolve());
            }),
        });
      },
    );

    server.on("error", (err: Error) => {
      reject(err);
    });
  });
}
