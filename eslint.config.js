import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";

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
        // vite.config*.ts는 apps/web/tsconfig.json(src만 포함)에 안 걸리므로
        // apps/web/tsconfig.node.json을 기본 프로젝트로 빌려 쓴다.
        projectService: {
          allowDefaultProject: [
            "apps/web/vite.config.ts",
            "apps/web/vite.config.test.ts",
          ],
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
]);
