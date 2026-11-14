import { defineConfig } from "electron-vite";

// main·preload를 각각 한 파일로 번들한다 — 서버(Hono·ws)·shared까지 안에 넣어 설치 파일에
// node_modules가 필요 없게(3단계 설계 §3.1). 렌더러는 따로 만들지 않는다(apps/web 빌드를
// 서버가 내보낸다). 패키지가 "type": "module"이 아니라 둘 다 CommonJS로 나온다 — 샌드박스
// preload는 ESM을 못 쓴다.
export default defineConfig({
  main: {
    build: { externalizeDeps: false },
  },
  preload: {
    build: { externalizeDeps: false },
  },
});
