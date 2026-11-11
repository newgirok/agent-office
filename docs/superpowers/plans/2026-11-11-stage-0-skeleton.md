# 0단계(골격) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `pnpm install` 뒤 빈 앱으로 `dev`·`typecheck`·`lint`·`test`가 돌고 CI가 통과하는 pnpm + Turborepo 모노레포를 세운다.

**Architecture:** `packages/shared`가 호스트(127.0.0.1 고정)와 포트(환경 변수로만 덮음)를 정하는 단일 소스다. `apps/server`(Hono)와 `apps/web`(Vite + React)이 그것을 가져다 쓴다. 빌드 없이 `.ts`를 그대로 쓴다 — 서버는 Node 내장 형 제거, 화면은 Vite, 테스트는 Vitest.

**Tech Stack:** Node 24 · pnpm 12 · Turborepo 2.11 · TypeScript 6.0 · ESLint 10 + typescript-eslint 8 + Prettier 3 · Vitest 5 · Vite 8 + React 19 · Hono 4 + @hono/node-server 2 · GitHub Actions

**Spec:** [docs/superpowers/specs/2026-11-11-stage-0-skeleton-design.md](../specs/2026-11-11-stage-0-skeleton-design.md) — 승인됨. 실행자는 이 계획과 설계 문서를 함께 읽는다.

**브랜치:** 0단계 전체가 작업 하나 → 브랜치 하나 `chore/stage-0-skeleton`, PR 하나. 0단계는 직렬로만(CLAUDE.md 병렬 규칙).

## Global Constraints

- 듣는 주소는 **`127.0.0.1`** 고정. 설정·환경 변수로 바꿀 수 없다(보안 S1, 설계 §4.5).
- 포트: 서버 **4280**, 화면 개발 **4281**. 환경 변수 `AGENT_OFFICE_SERVER_PORT`·`AGENT_OFFICE_WEB_PORT`로만 덮는다.
- 의존성은 설계 §6의 0단계 목록만: `typescript@~6.0.3`(6.1 미만 — typescript-eslint 범위) · `turbo@^2.11` · `eslint@^10` · `typescript-eslint@^8` · `eslint-plugin-react-hooks` · `globals` · `prettier@^3` · `vitest@^5` · `@types/node@^24` · `vite@^8` · `@vitejs/plugin-react@^6` · `react@^19` · `react-dom@^19` · `@types/react@^19` · `@types/react-dom@^19` · `hono@^4` · `@hono/node-server@^2`. **이 밖의 패키지가 필요해 보이면 멈추고 보고한다**(승인 필수 영역).
- 의존성 설치 스크립트(postinstall)는 허용하지 않는다. pnpm이 허용을 요구하면 멈추고 보고한다(S7).
- **바깥으로 보내지 않는다(S7):** Turborepo 텔레메트리를 끈다 — 로컬은 `pnpm exec turbo telemetry disable`, CI는 `TURBO_TELEMETRY_DISABLED=1`·`DO_NOT_TRACK=1`.
- `engines.node` = `>=24.12.0`, `.nvmrc` = `24`, `packageManager` = `pnpm@12.19.0`.
- TypeScript strict, `any` 금지(`@typescript-eslint/no-explicit-any: error`). 파일·폴더 kebab-case, 컴포넌트·타입 PascalCase.
- 패키지 이름: 루트 `dumb-dumb-agent-office`, `@dumb-dumb-agent-office/shared` · `/server` · `/web`. 모두 `"private": true`, `"type": "module"`.
- 상대 import는 `.ts`·`.tsx` 확장자를 붙인다(Node 형 제거 규칙). `enum`·`namespace`·매개변수 속성 금지(`erasableSyntaxOnly`).
- npm 스크립트는 Windows·Linux 둘 다에서 돈다 — `rm -rf`, `VAR=x cmd` 같은 셸 문법 금지.
- 커밋: `type(scope): 한국어 요약 — 세부`, `Co-Authored-By` 줄 없음. main에 직접 커밋·push 금지.

## Review Focus

1. **포트가 이미 쓰이는 중** → 서버는 `EADDRINUSE`로 분명히 실패해야 하고(멈추거나 조용히 넘어가지 않음), 화면은 다른 포트로 옮겨 가지 않고 실패해야 한다(1단계 Origin 허용 목록이 4281에 묶인다). → Task 2 테스트 `rejects when the port is taken`, Task 3 테스트 `strictPort`.
2. **잘못된 포트 값**(`abc`·`0`·`65536`·`4280.5`) → 변수 이름이 든 오류로 바로 멈춘다. `NaN`으로 listen하지 않는다. → Task 1 테스트.
3. **누군가 `HOST=0.0.0.0`을 넣음** → 그래도 127.0.0.1에 바인딩한다. → Task 2 테스트 `ignores HOST env`.
4. **Windows에서 개발** → 스크립트·줄바꿈이 Windows에서도 돈다. → Task 4 CI에 `windows-latest`.
5. **서버가 작업 공간 패키지의 `.ts`를 Node 형 제거로 못 불러옴**(`node_modules` 아래 `.ts` 금지 규칙) → `pnpm dev`로 실제 띄워 확인. → Task 2 Step 6.

---

### Task 0: 준비

**Files:** 없음(환경)

- [ ] **Step 1: pnpm 12로 올리기** — `pnpm self-update 12.19.0`(안 되면 `npm i -g pnpm@12.19.0` — 이 PC의 pnpm은 nvm4w Node 폴더에 있다). 확인: `pnpm -v` → `12.19.0`.
- [ ] **Step 2: 작업 공간** — superpowers `using-git-worktrees`로 `chore/stage-0-skeleton` 브랜치 worktree를 만든다.
- [ ] **Step 3: 설계·계획 커밋** — 이 계획과 설계 문서를 첫 커밋으로.

```bash
git add docs/superpowers/specs/2026-11-11-stage-0-skeleton-design.md docs/superpowers/plans/2026-11-11-stage-0-skeleton.md
git commit -m "docs(docs): 0단계 설계·구현 계획 — 기술 선택·분류(상태 5·활동 10)·포트 4280/4281"
```

---

### Task 1: 작업 공간 뿌리 + `packages/shared` 설정 모듈

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `turbo.json`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.prettierignore`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`, `packages/shared/src/config.ts`
- Test: `packages/shared/src/config.test.ts`
- Modify: `.gitignore` (Vitest 5 결과 폴더 `.vitest/`)

**Interfaces:**
- Produces (`@dumb-dumb-agent-office/shared`, `exports` → `./src/index.ts`):
  - `export const HOST: '127.0.0.1'`
  - `export const DEFAULT_PORTS: { readonly server: 4280; readonly web: 4281 }`
  - `export interface Ports { server: number; web: number }`
  - `export function readPorts(env: Readonly<Record<string, string | undefined>>): Ports`

**뿌리 설정 내용(정해진 것만):**
- `package.json` 스크립트: `dev`·`build`·`typecheck`·`lint`·`test` = `turbo run <같은 이름>`, `format` = `prettier --write .`, `format:check` = `prettier --check .`.
- `pnpm-workspace.yaml`: `packages: [apps/*, packages/*]`.
- `turbo.json`: `dev` = `{ cache: false, persistent: true }`, `build` = `{ outputs: ["dist/**"] }`, `typecheck`·`lint`·`test` = `{}`(빌드를 기다리지 않음 — shared는 `.ts` 그대로).
- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions`, `noEmit`, `skipLibCheck`, `target: es2023`. `module`/`moduleResolution`은 패키지 tsconfig가 정한다(shared·server = `nodenext`, web = `esnext`/`bundler`).
- `eslint.config.js`: `defineConfig`(from `eslint/config`) + `typescript-eslint` 타입 인식 recommended(`parserOptions.projectService: true`) + `no-explicit-any: error`. 무시: `**/dist`, `**/.turbo`, `**/.vitest`, `.claude/**`, `.playwright/**`.
- `.prettierrc`: `{ "endOfLine": "lf" }` 외 기본값. `.prettierignore`: `pnpm-lock.yaml`, `.claude/`, `.playwright/`, `docs/` (문서 서식은 docs-writer 몫).
- 각 패키지 스크립트: `typecheck` = `tsc --noEmit -p .`, `lint` = `eslint .`, `test` = `vitest run`.

- [ ] **Step 1: 뿌리 파일과 shared 뼈대를 만들고 설치** — 의존성은 루트 devDependencies로(`typescript`·`turbo`·`eslint`·`typescript-eslint`·`globals`·`prettier`·`vitest`·`@types/node`). 그다음 `pnpm install`, `pnpm exec turbo telemetry disable`.
  확인: `pnpm install`이 경고 없이 끝나고 설치 스크립트 허용을 묻지 않는다. `pnpm exec turbo telemetry status` → disabled.

- [ ] **Step 2: 실패하는 테스트 작성** — `packages/shared/src/config.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_PORTS, HOST, readPorts } from './config.ts';

describe('config', () => {
  it('fixes host to loopback', () => {
    expect(HOST).toBe('127.0.0.1');
  });

  it('uses default ports when env is empty', () => {
    expect(readPorts({})).toEqual({ server: 4280, web: 4281 });
    expect(DEFAULT_PORTS).toEqual({ server: 4280, web: 4281 });
  });

  it('treats empty string as unset', () => {
    expect(readPorts({ AGENT_OFFICE_SERVER_PORT: '' }).server).toBe(4280);
  });

  it('overrides ports from env', () => {
    expect(readPorts({ AGENT_OFFICE_SERVER_PORT: '5000', AGENT_OFFICE_WEB_PORT: '5001' })).toEqual({
      server: 5000,
      web: 5001,
    });
  });

  it.each(['abc', '0', '65536', '4280.5', '-1', ' 4280'])('rejects invalid port %j', (value) => {
    expect(() => readPorts({ AGENT_OFFICE_WEB_PORT: value })).toThrow(/AGENT_OFFICE_WEB_PORT/);
  });

  it('ignores host-like env vars', () => {
    expect(readPorts({ HOST: '0.0.0.0', AGENT_OFFICE_HOST: '0.0.0.0' })).toEqual({ server: 4280, web: 4281 });
  });
});
```

- [ ] **Step 3: 실패 확인** — `pnpm --filter @dumb-dumb-agent-office/shared test` → FAIL(`config.ts` 없음).
- [ ] **Step 4: `config.ts` 구현** — 위 Interfaces 그대로. 유효한 포트 = `/^[0-9]+$/`에 맞고 1~65535인 정수. `index.ts`는 `config.ts`를 다시 내보낸다.
- [ ] **Step 5: 통과 확인** — `pnpm test` → shared PASS. `pnpm typecheck`·`pnpm lint`·`pnpm format:check` → 모두 통과.
- [ ] **Step 6: 커밋**

```bash
git add package.json pnpm-workspace.yaml pnpm-lock.yaml .nvmrc turbo.json tsconfig.base.json eslint.config.js .prettierrc .prettierignore .gitignore packages/shared
git commit -m "feat(shared): 작업 공간 골격과 포트 설정 — pnpm·turbo·TS 6·ESLint·Prettier, 호스트 고정·readPorts"
```

---

### Task 2: `apps/server` — 127.0.0.1에서 듣기만 하는 Hono 서버

**Files:**
- Create: `apps/server/package.json`, `apps/server/tsconfig.json`, `apps/server/src/server.ts`, `apps/server/src/main.ts`
- Test: `apps/server/src/server.test.ts`

**Interfaces:**
- Consumes: `HOST`, `readPorts` (Task 1)
- Produces:
  - `export interface RunningServer { readonly host: string; readonly port: number; close(): Promise<void> }`
  - `export function startServer(port: number): Promise<RunningServer>` — `port`에 `0`을 주면 빈 포트(테스트용).
- 스크립트: `dev` = `node --watch src/main.ts`, `start` = `node src/main.ts`.

- [ ] **Step 1: 의존성 추가** — `pnpm --filter @dumb-dumb-agent-office/server add hono @hono/node-server`, `add @dumb-dumb-agent-office/shared@workspace:*`.
- [ ] **Step 2: 실패하는 테스트 작성** — `apps/server/src/server.test.ts`

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { startServer, type RunningServer } from './server.ts';

const running: RunningServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.close()));
});

describe('startServer', () => {
  it('binds to 127.0.0.1 only', async () => {
    const s = await startServer(0);
    running.push(s);
    expect(s.host).toBe('127.0.0.1');
    expect(s.port).toBeGreaterThan(0);
  });

  it('has no routes yet', async () => {
    const s = await startServer(0);
    running.push(s);
    const res = await fetch(`http://127.0.0.1:${s.port}/`);
    expect(res.status).toBe(404);
  });

  it('ignores HOST env', async () => {
    process.env.HOST = '0.0.0.0';
    try {
      const s = await startServer(0);
      running.push(s);
      expect(s.host).toBe('127.0.0.1');
    } finally {
      delete process.env.HOST;
    }
  });

  it('rejects when the port is taken', async () => {
    const a = await startServer(0);
    running.push(a);
    await expect(startServer(a.port)).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
});
```

- [ ] **Step 3: 실패 확인** — `pnpm --filter @dumb-dumb-agent-office/server test` → FAIL(`server.ts` 없음).
- [ ] **Step 4: `server.ts` 구현** — 경로 없는 `new Hono()`를 `serve({ fetch, hostname: HOST, port })`로 띄운다. listening 콜백의 주소로 resolve, 서버의 `error` 이벤트로 reject. `close()`는 서버를 닫고 끝날 때 resolve.
  `main.ts`: `startServer(readPorts(process.env).server)` 뒤 `console.log(\`server listening on http://${host}:${port}\`)`. 실패하면 오류를 stderr에 쓰고 종료 코드 1.
- [ ] **Step 5: 통과 확인** — `pnpm test`·`pnpm typecheck`·`pnpm lint` → 통과.
- [ ] **Step 6: 실제로 띄워 보기(Review Focus 5)** — `pnpm --filter @dumb-dumb-agent-office/server start` → `server listening on http://127.0.0.1:4280`. 다른 터미널에서 `curl -i http://127.0.0.1:4280/` → `404`. 끈다.
  `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`이 나면 **멈추고 보고한다**(대안 `tsx`는 새 의존성 — 승인 필요).
- [ ] **Step 7: 커밋**

```bash
git add apps/server pnpm-lock.yaml
git commit -m "feat(server): 빈 Hono 서버 — 127.0.0.1:4280 고정 바인딩, 포트 충돌 시 실패"
```

---

### Task 3: `apps/web` — 빈 Vite + React 화면

**Files:**
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/app.tsx`
- Test: `apps/web/src/app.test.tsx`, `apps/web/vite.config.test.ts`

**Interfaces:**
- Consumes: `HOST`, `readPorts` (Task 1)
- Produces: `export function App(): React.JSX.Element` (`src/app.tsx`) — 0단계에서는 `<h1>dumb-dumb-agent-office</h1>` 하나.
- 스크립트: `dev` = `vite`, `build` = `vite build`, `preview` = `vite preview`.
- `vite.config.ts`: `plugins: [react()]`, `server`·`preview` 모두 `{ host: HOST, port: readPorts(process.env).web, strictPort: true }`.
- `index.html`: `<html lang="ko">`, `<title>dumb-dumb-agent-office</title>`. 외부 글꼴·스크립트 링크 없음(S7).

- [ ] **Step 1: 의존성 추가** — `react`·`react-dom`(dependencies), `vite`·`@vitejs/plugin-react`·`@types/react`·`@types/react-dom`·`eslint-plugin-react-hooks`(devDependencies), `@dumb-dumb-agent-office/shared@workspace:*`. 루트 `eslint.config.js`에 `apps/web/**/*.{ts,tsx}` 대상으로 react-hooks recommended flat 설정과 `globals.browser`를 더한다.
- [ ] **Step 2: 실패하는 테스트 작성**

`apps/web/src/app.test.tsx`:
```tsx
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { App } from './app.tsx';

it('renders the app title', () => {
  expect(renderToStaticMarkup(<App />)).toContain('dumb-dumb-agent-office');
});
```

`apps/web/vite.config.test.ts`:
```ts
import { expect, it } from 'vitest';
import config from './vite.config.ts';

it('dev and preview servers listen on 127.0.0.1:4281 without falling back to another port', () => {
  for (const server of [config.server, config.preview]) {
    expect(server).toMatchObject({ host: '127.0.0.1', port: 4281, strictPort: true });
  }
});
```

- [ ] **Step 3: 실패 확인** — `pnpm --filter @dumb-dumb-agent-office/web test` → FAIL.
- [ ] **Step 4: 구현** — 위 Interfaces 그대로. `main.tsx`는 `#root`에 `createRoot(...).render(<StrictMode><App /></StrictMode>)`.
- [ ] **Step 5: 통과 확인** — `pnpm test`·`pnpm typecheck`·`pnpm lint`·`pnpm build` → 통과.
- [ ] **Step 6: 실제로 띄워 보기** — `pnpm dev`(turbo가 server·web 둘 다) → 서버 `127.0.0.1:4280`, Vite `http://127.0.0.1:4281/`. playwright-cli로 4281을 열어 제목이 보이는 스크린숏을 남긴다(리뷰 리포트용 — 저장소에 넣지 않음). 4281을 다른 프로세스가 쓰는 중이면 Vite가 다른 포트로 가지 않고 실패하는지 한 번 확인한다.
- [ ] **Step 7: 커밋**

```bash
git add apps/web eslint.config.js pnpm-lock.yaml
git commit -m "feat(web): 빈 Vite·React 화면 — 127.0.0.1:4281 고정(strictPort)"
```

---

### Task 4: CI · 명령어 · ADR

**Files:**
- Create: `.github/workflows/ci.yml`, `docs/adr/002-stage-0-stack.md`
- Modify: `CLAUDE.md`("명령어" 절), `docs/adr/001-local-only-hook-events.md`(상태 → Accepted, "0단계에서 정할 것"에 ADR 002 링크), `docs/adr/README.md`(표에 ADR 002, ADR 001 상태)

**CI 내용(정해진 것):**
- 트리거: `pull_request`, `push: branches: [main]`.
- `env`: `TURBO_TELEMETRY_DISABLED: 1`, `DO_NOT_TRACK: 1`.
- matrix: `{ os: ubuntu-latest, node: [24, 26] }` + `{ os: windows-latest, node: 24 }`.
- 단계: `actions/checkout@v7` → `pnpm/action-setup@v6`(버전은 `packageManager`에서) → `actions/setup-node@v7`(`node-version: ${{ matrix.node }}`, `cache: pnpm`) → `pnpm install --frozen-lockfile` → `pnpm format:check` → `pnpm turbo run typecheck lint test build`.
- `permissions: contents: read`.

**ADR 002 내용:** 설계 문서 §4.1~4.6·§5의 결정과 근거 표를 ADR 형식(`상태` → `결정` → `배경` → `근거 (조사)` → `결과`)으로 옮긴다. 상태는 `Accepted`(2026-11-11 사용자 승인). 조사 수치는 출처와 날짜를 함께.

**CLAUDE.md 명령어 절:**

```
pnpm install          # 의존성 (pnpm 12, Node 24)
pnpm dev              # 서버 127.0.0.1:4280 + 화면 http://127.0.0.1:4281
pnpm test             # Vitest (모든 패키지)
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint
pnpm format           # Prettier (확인만: pnpm format:check)
```

- [ ] **Step 1: 위 파일을 쓴다.**
- [ ] **Step 2: 로컬 확인** — `pnpm install --frozen-lockfile && pnpm format:check && pnpm turbo run typecheck lint test build` → 모두 통과.
- [ ] **Step 3: 커밋**

```bash
git add .github/workflows/ci.yml CLAUDE.md docs/adr
git commit -m "chore(docs): CI·명령어·ADR 002 — Node 24/26·Windows CI, 텔레메트리 끔, ADR 001 Accepted"
```

- [ ] **Step 4: push·PR·CI** — `git push -u origin chore/stage-0-skeleton`, `gh pr create`(본문: 무엇을·왜·확인 방법·스크린숏 위치). `gh pr checks --watch` → 세 matrix 모두 통과.

---

### 마무리 (CLAUDE.md 검수 → 승인② → 머지)

- `reviewer` 에이전트(항상) · `security` 에이전트(서버 듣는 주소·설정 파일·의존성을 건드렸으므로).
- 실패하면 고치고 다시. 두 번 되돌려도 안 되면 사용자를 부른다.
- ★승인②: 사용자에게 리뷰 리포트 + Task 3 스크린숏 + CI 결과를 보여 준다.
- 머지는 superpowers `finishing-a-development-branch`, 머지 뒤 `docs-writer`(백엔드 규칙의 hook 방식, 보안 S3·S8 추가, 화면 규칙의 렌더러·말풍선, PRD 분류·행동, 로드맵 0단계 완료, 에셋 대장 "Clawd·팬아트 금지").

## 설계와 다르게 정한 것 (내 판단)

- 설계 §6의 **루트 `vitest.config.ts`(test.projects)는 뺀다.** 테스트를 turbo가 패키지별로 돌리므로 겹친다. Vitest 5는 상위 폴더 설정을 찾지 않아, 각 패키지는 자기 설정(web은 `vite.config.ts`)으로 돈다.
- `format`은 turbo가 아니라 루트에서 Prettier 한 번(저장소 전체가 대상).
- 커밋 scope 목록(web·server·shared·hooks·docs)에 루트·CI용이 없어, 뿌리 설정은 Task 1(`shared`)에, CI는 Task 4(`docs`)에 묶는다.
