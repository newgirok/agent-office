/**
 * git 브랜치 읽기 — 설계 §4.4 "브랜치".
 *
 * `cwd`에서 위로 `.git`을 찾아 `HEAD`를 읽는다. worktree(`.git`이 파일이고 안에
 * `gitdir: <경로>`가 적힌 경우)도 그 `gitdir`의 `HEAD`를 따라간다. 자식 프로세스를 쓰지
 * 않고 `node:fs`만으로 읽으며, 실패하면(권한 없음·`.git` 없음·형식 다름 등) 전부 `null`을
 * 돌려준다.
 */

import { closeSync, openSync, readSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

const MAX_WALK_LEVELS = 64;
const MAX_READ_BYTES = 4096;
const CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 256;
/** Windows 최대 경로 길이(32767, `\\?\` 접두 기준)를 넘는 cwd는 fs를 건드리지 않는다. */
const MAX_CWD_LENGTH = 32_767;

/**
 * UNC 경로(`\\host\share\...`·`//host/share/...`)나 Windows 장치 경로(`\\?\...`·`\\.\...`)는
 * 전부 구분자 두 개로 시작한다. 이 꼴이면 `statSync`가 SMB로 네트워크 접속을 시도해 수십 초
 * 멈출 수 있으므로(S7) `locateGit`이 fs를 아예 건드리지 않고 `null`을 돌려준다. `.git` 파일의
 * `gitdir:` 값이 이 꼴일 때도 같은 이유로 따라가지 않는다.
 */
const UNC_OR_DEVICE_PATH_PATTERN = /^[\\/]{2}/;

/** 파일을 최대 `MAX_READ_BYTES`까지만 읽는다. 없거나 읽을 수 없으면 `null`. */
function readCapped(path: string): string | null {
  let fd: number;
  try {
    fd = openSync(path, "r");
  } catch {
    return null;
  }
  try {
    const buffer = Buffer.alloc(MAX_READ_BYTES);
    const bytesRead = readSync(fd, buffer, 0, MAX_READ_BYTES, 0);
    return buffer.toString("utf8", 0, bytesRead);
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
}

/**
 * `.git`이 있는 폴더(`dir`)와 실제 git 디렉터리(`gitDir` — `.git`이 폴더면 그 자신, 파일이면
 * `gitdir:`이 가리키는 절대 경로)를 함께 담는다. `project-name.ts`가 worktree 판별에 쓴다.
 */
export interface GitLocation {
  readonly dir: string;
  readonly gitDir: string;
}

/** `cwd`에서 위로 올라가며 `.git`을 찾는다. */
export function locateGit(cwd: string): GitLocation | null {
  if (UNC_OR_DEVICE_PATH_PATTERN.test(cwd) || cwd.length > MAX_CWD_LENGTH) {
    return null;
  }
  let dir = resolve(cwd);
  for (let level = 0; level < MAX_WALK_LEVELS; level++) {
    const gitPath = join(dir, ".git");
    let stat: ReturnType<typeof statSync> | null;
    try {
      stat = statSync(gitPath);
    } catch {
      stat = null;
    }

    if (stat?.isDirectory()) {
      return { dir, gitDir: gitPath };
    }

    if (stat?.isFile()) {
      const content = readCapped(gitPath);
      const match = content?.match(/^gitdir:\s*(.+?)\s*$/m);
      if (!match) {
        return null;
      }
      const rawGitDir = match[1];
      if (rawGitDir === undefined) {
        return null;
      }
      const gitDir = isAbsolute(rawGitDir)
        ? rawGitDir
        : resolve(dir, rawGitDir);
      if (UNC_OR_DEVICE_PATH_PATTERN.test(gitDir)) {
        return null;
      }
      return { dir, gitDir };
    }

    const parent = dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
  return null;
}

/** `HEAD` 내용에서 브랜치 이름(또는 sha 앞 7자)을 뽑는다. */
function parseHead(content: string): string | null {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const refMatch = /^ref:\s*(\S+)/.exec(trimmed);
  if (refMatch) {
    const ref = refMatch[1];
    if (ref === undefined) {
      return null;
    }
    const prefix = "refs/heads/";
    return ref.startsWith(prefix) ? ref.slice(prefix.length) : null;
  }

  return trimmed.slice(0, 7);
}

/** `cwd`가 속한 git 저장소의 현재 브랜치 이름을 읽는다. 실패하면 `null`. */
export function readGitBranch(cwd: string): string | null {
  try {
    const location = locateGit(cwd);
    if (location === null) {
      return null;
    }
    const content = readCapped(join(location.gitDir, "HEAD"));
    return content === null ? null : parseHead(content);
  } catch {
    return null;
  }
}

/**
 * `readGitBranch`를 경로별로 30초 동안 기억하는 판을 만든다. cwd가 계속 바뀌며 끝없이 늘어나지
 * 않도록 `MAX_CACHE_ENTRIES`개로 상한을 두고, 넘으면 가장 먼저 넣은 cwd(Map 삽입 순서 첫
 * 키)를 지운다.
 */
export function createBranchReader(
  read: (cwd: string) => string | null = readGitBranch,
  now: () => number = Date.now,
): (cwd: string) => string | null {
  const cache = new Map<string, { branch: string | null; expiresAt: number }>();

  return (cwd: string): string | null => {
    const cached = cache.get(cwd);
    const nowMs = now();
    if (cached && nowMs < cached.expiresAt) {
      return cached.branch;
    }
    const branch = read(cwd);
    if (!cache.has(cwd) && cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(cwd, { branch, expiresAt: nowMs + CACHE_TTL_MS });
    return branch;
  };
}
