// electron-builder afterPack 훅 — 빌드된 화면(apps/web/dist)을 resources/web으로 실제
// 복사한다(3단계 설계 §4). 서버의 정적 서빙이 폴더 밖을 따라가지 않도록 링크(심볼릭
// 링크·정션)는 따라가 진짜 파일로 복사하고, 복사 뒤 링크가 하나라도 남았으면 패키징을 멈춘다.

import { cpSync, existsSync, lstatSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const WEB_DIST = resolve(import.meta.dirname, "..", "..", "web", "dist");

/** `dir` 아래에 보통 파일·폴더만 있는지 본다(Windows 정션도 lstat에선 링크로 보인다). */
function assertOnlyPlainEntries(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      assertOnlyPlainEntries(path);
    } else if (!stat.isFile()) {
      throw new Error(
        `resources/web에 보통 파일이 아닌 항목이 있어요: ${path}`,
      );
    }
  }
}

export default function afterPack(context) {
  if (!existsSync(join(WEB_DIST, "index.html"))) {
    throw new Error(
      "apps/web/dist가 없어요 — pnpm --filter @agent-office/web build 먼저",
    );
  }
  const resources = join(context.appOutDir, "resources");
  // Electron 기본 앱 — OnlyLoadAppFromAsar fuse로 어차피 못 열지만 싣지 않는다
  // (electronDist로 받은 Electron을 그대로 복사하면 따라온다).
  rmSync(join(resources, "default_app.asar"), { force: true });
  const target = join(resources, "web");
  rmSync(target, { recursive: true, force: true });
  cpSync(WEB_DIST, target, { recursive: true, dereference: true });
  assertOnlyPlainEntries(target);
}
