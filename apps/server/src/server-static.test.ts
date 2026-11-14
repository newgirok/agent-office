import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer, type RunningServer } from "./server.ts";

// 실제 서버에서 요청 경로를 고치지 않고(정규화 없이) 그대로 보내 본다 — `fetch`·
// `app.request`는 `..`를 URL 단계에서 미리 접어 버려 이 경로를 못 만든다.
let base = "";
let webDir = "";

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "agent-office-static-raw-"));
  webDir = join(base, "web");
  mkdirSync(webDir, { recursive: true });
  writeFileSync(join(webDir, "index.html"), "<p>office</p>");
  writeFileSync(join(base, "secret"), "SECRET");
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

const running: RunningServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.close()));
});

function rawGet(
  port: number,
  path: string,
): Promise<{ status: number | undefined; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: "127.0.0.1", port, path, method: "GET" },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          body += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode, body }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}

describe("정적 화면 — 실제 서버, 고치지 않은 경로", () => {
  it("GET / → index.html 200", async () => {
    const s = await startServer(0, { staticDir: webDir });
    running.push(s);
    const res = await rawGet(s.port, "/");
    expect(res.status).toBe(200);
    expect(res.body).toBe("<p>office</p>");
  });

  it.each([
    "/../secret",
    "/./../secret",
    "/..\\secret",
    "/%2e%2e/secret",
    "/..%2fsecret",
    "/..%5csecret",
    "/..%20/secret",
    "/.%20./secret",
    "/..%2e/secret",
    "/index.html::$DATA",
  ])("%s → 폴더 밖 파일을 주지 않는다", async (path) => {
    const s = await startServer(0, { staticDir: webDir });
    running.push(s);
    const res = await rawGet(s.port, path);
    expect(res.status).not.toBe(200);
    expect(res.body).not.toContain("SECRET");
  });
});
