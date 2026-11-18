import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";

const THREE_ONLY = "three는 lib/render3d/ 안에서만";
const RENDER3D_DYNAMIC_ONLY =
  "render3d는 동적 import()로만 — 타입은 lib/render/office-renderer.ts에서";

export default defineConfig([
  {
    ignores: [
      "**/dist",
      "**/out",
      "**/.turbo",
      "**/.vitest",
      ".claude/**",
      ".playwright/**",
      ".superpowers/**",
    ],
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [...tseslint.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
    // tseslint.configs.recommended는 타입 전용 규칙뿐이라 핵심 JS 오류 규칙이
    // 꺼져 있다(no-undef 등). 새 의존성을 더하지 않고 여기서 직접 켠다.
    rules: {
      "no-undef": "error",
      "no-const-assign": "error",
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-func-assign": "error",
      "no-import-assign": "error",
      "no-self-assign": "error",
      "no-unsafe-finally": "error",
      "no-unsafe-negation": "error",
      "valid-typeof": "error",
      "no-redeclare": "error",
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [...tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        // vite.config*.ts(와 asset-files.test.ts)는 apps/web/tsconfig.json에 안 걸리므로
        // apps/web/tsconfig.node.json을 기본 프로젝트로 빌려 쓴다.
        projectService: {
          allowDefaultProject: [
            "apps/web/vite.config.ts",
            "apps/web/vite.config.test.ts",
            // Node fs로 에셋 폴더·CSS 글을 읽는 테스트 — tsconfig.node.json이 맡는다.
            "apps/web/src/lib/render3d/asset-files.test.ts",
            "apps/web/src/lib/render/overlay-css.test.ts",
            "apps/web/src/features/office/app-title-bar-css.test.ts",
            "apps/web/src/features/office/history-panel-css.test.ts",
            "apps/web/src/features/office/office-view-css.test.ts",
            "apps/web/src/assets/fonts/asset-files.test.ts",
            "apps/web/src/styles/fonts.test.ts",
          ],
          // 기본값 8을 막 넘겨(9) typescript-eslint가 느려진다고 거절한다 — 늘어난
          // 파일 수만큼만 올린다(새 Node 테스트 파일이 더 느는 정도가 아님).
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 9,
          defaultProject: "apps/web/tsconfig.node.json",
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  // Node 전역은 여기서만 준다 — apps/web/src는 브라우저에서 돌므로 뺀다
  // (vite.config.ts 같은 apps/web의 다른 ts 파일은 Node에서 돌아 그대로 받는다).
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["apps/web/src/**"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: globals.browser,
    },
  },
  // 렌더러 경계 — three는 lib/render3d/ 안에서만. lib/render/(감독·배치·투영
  // 계산)는 렌더러를 모르므로 render3d도 import하지 않는다. 화면은
  // render3d/three-renderer.ts를 동적 import()로만 부른다 — render3d 밖의 정적
  // import(타입 포함)는 막고, 동적 import()는 이 규칙이 보지 않아 그대로 통과한다.
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    ignores: ["apps/web/src/lib/render3d/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["three", "three/*"], message: THREE_ONLY },
            { group: ["**/render3d/**"], message: RENDER3D_DYNAMIC_ONLY },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/web/src/lib/render/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["three", "three/*"], message: THREE_ONLY },
            {
              group: ["**/render3d/**"],
              message: "lib/render/는 렌더러(render3d)를 모른다",
            },
          ],
        },
      ],
    },
  },
]);
