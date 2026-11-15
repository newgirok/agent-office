import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBranchReader, locateGit, readGitBranch } from "./git-branch.ts";

/**
 * UNC·장치 경로(`\\host\share\x` 꼴)는 `locateGit`이 fs를 아예 건드리지 않아야 한다(S7 —
 * 실제 SMB 접속을 막기 위해). 이를 검증하려면 `statSync`·`openSync` 호출 자체를 가로채야
 * 하는데, 실제 네트워크 호스트에 접근하면 테스트가 느려지거나 걸릴 수 있으므로 UNC 꼴 경로는
 * 절대 실제 `fs`로 넘기지 않고 ENOENT로만 흉내 낸다(그 밖의 경로는 실제 `fs`로 그대로 넘겨
 * 기존 테스트 동작은 바꾸지 않는다).
 */
const statSyncCalls: string[] = [];
const openSyncCalls: string[] = [];
const UNC_LIKE_PATTERN = /^[\\/]{2}/;

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    statSync: (...args: Parameters<typeof actual.statSync>) => {
      const target = String(args[0]);
      statSyncCalls.push(target);
      if (UNC_LIKE_PATTERN.test(target)) {
        const error = new Error("ENOENT (test stub)") as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      return actual.statSync(...args);
    },
    openSync: (...args: Parameters<typeof actual.openSync>) => {
      const target = String(args[0]);
      openSyncCalls.push(target);
      if (UNC_LIKE_PATTERN.test(target)) {
        const error = new Error("ENOENT (test stub)") as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      return actual.openSync(...args);
    },
  };
});

beforeEach(() => {
  statSyncCalls.length = 0;
  openSyncCalls.length = 0;
});

const dirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "agent-office-git-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("readGitBranch", () => {
  it("일반 .git 폴더의 HEAD가 refs/heads를 가리키면 그 이름을 돌려준다", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));
    writeFileSync(join(repo, ".git", "HEAD"), "ref: refs/heads/feat/x\n");

    expect(readGitBranch(repo)).toBe("feat/x");
  });

  it("하위 폴더에서 시작해도 위로 올라가며 .git을 찾는다", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));
    writeFileSync(join(repo, ".git", "HEAD"), "ref: refs/heads/main\n");
    const nested = join(repo, "a", "b");
    mkdirSync(nested, { recursive: true });

    expect(readGitBranch(nested)).toBe("main");
  });

  it("HEAD가 detached(sha)면 앞 7자를 돌려준다", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));
    writeFileSync(
      join(repo, ".git", "HEAD"),
      "4b825dc642cb6eb9a060e54bf8d69288fbee4904\n",
    );

    expect(readGitBranch(repo)).toBe("4b825dc");
  });

  it("worktree(.git이 파일이고 gitdir:를 따라감)도 그 HEAD를 읽는다", () => {
    const root = makeTempDir();
    const mainGitDir = join(root, "main-repo", ".git");
    mkdirSync(mainGitDir, { recursive: true });
    const worktreeGitDir = join(mainGitDir, "worktrees", "wt1");
    mkdirSync(worktreeGitDir, { recursive: true });
    writeFileSync(
      join(worktreeGitDir, "HEAD"),
      "ref: refs/heads/stage-1/events\n",
    );

    const worktreeDir = join(root, "worktree");
    mkdirSync(worktreeDir);
    writeFileSync(join(worktreeDir, ".git"), `gitdir: ${worktreeGitDir}\n`);

    expect(readGitBranch(worktreeDir)).toBe("stage-1/events");
  });

  it(".git이 없으면 null을 돌려준다", () => {
    const repo = makeTempDir();
    expect(readGitBranch(repo)).toBeNull();
  });

  it("HEAD 파일이 없으면 null을 돌려준다", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));
    expect(readGitBranch(repo)).toBeNull();
  });
});

describe("locateGit", () => {
  it("일반 .git 폴더 → dir은 루트, gitDir은 그 안의 .git", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));

    expect(locateGit(repo)).toEqual({ dir: repo, gitDir: join(repo, ".git") });
  });

  it("worktree(.git 파일) → gitDir은 gitdir: 대상", () => {
    const root = makeTempDir();
    const worktreeGitDir = join(root, "main-repo", ".git", "worktrees", "wt1");
    mkdirSync(worktreeGitDir, { recursive: true });
    const worktreeDir = join(root, "worktree");
    mkdirSync(worktreeDir);
    writeFileSync(join(worktreeDir, ".git"), `gitdir: ${worktreeGitDir}\n`);

    expect(locateGit(worktreeDir)).toEqual({
      dir: worktreeDir,
      gitDir: worktreeGitDir,
    });
  });

  it(".git이 없으면 null", () => {
    const repo = makeTempDir();
    expect(locateGit(repo)).toBeNull();
  });
});

describe("locateGit - UNC·장치 경로", () => {
  it("UNC 경로(\\\\host\\share\\x)는 fs를 건드리지 않고 null", () => {
    expect(locateGit("\\\\host\\share\\x")).toBeNull();
    expect(statSyncCalls).toEqual([]);
  });

  it("UNC 경로(//host/share/x, 슬래시)도 fs를 건드리지 않고 null", () => {
    expect(locateGit("//host/share/x")).toBeNull();
    expect(statSyncCalls).toEqual([]);
  });

  it("Windows 장치 경로(\\\\?\\C:\\x)도 fs를 건드리지 않고 null", () => {
    expect(locateGit("\\\\?\\C:\\x")).toBeNull();
    expect(statSyncCalls).toEqual([]);
  });

  it("Windows 장치 경로(\\\\.\\C:\\x)도 fs를 건드리지 않고 null", () => {
    expect(locateGit("\\\\.\\C:\\x")).toBeNull();
    expect(statSyncCalls).toEqual([]);
  });

  it("cwd가 Windows 최대 경로 길이(32767)를 넘으면 fs를 건드리지 않고 null", () => {
    const longCwd = "C:\\" + "a".repeat(32_767);
    expect(locateGit(longCwd)).toBeNull();
    expect(statSyncCalls).toEqual([]);
  });
});

describe("locateGit - gitdir:가 UNC·장치 경로", () => {
  it("gitdir: \\\\host\\share\\x 면 null을 돌려주고 그 경로를 열지 않는다", () => {
    const worktreeDir = makeTempDir();
    writeFileSync(join(worktreeDir, ".git"), "gitdir: \\\\host\\share\\x\n");

    expect(locateGit(worktreeDir)).toBeNull();
    expect(openSyncCalls).not.toContain(join("\\\\host\\share\\x", "HEAD"));
  });

  it("gitdir: //host/x (슬래시) 면 null을 돌려주고 그 경로를 열지 않는다", () => {
    const worktreeDir = makeTempDir();
    writeFileSync(join(worktreeDir, ".git"), "gitdir: //host/x\n");

    expect(locateGit(worktreeDir)).toBeNull();
    expect(openSyncCalls).not.toContain(join("//host/x", "HEAD"));
  });

  it("gitdir: \\\\?\\C:\\x (장치 경로) 면 null을 돌려주고 그 경로를 열지 않는다", () => {
    const worktreeDir = makeTempDir();
    writeFileSync(join(worktreeDir, ".git"), "gitdir: \\\\?\\C:\\x\n");

    expect(locateGit(worktreeDir)).toBeNull();
    expect(openSyncCalls).not.toContain(join("\\\\?\\C:\\x", "HEAD"));
  });

  it("readGitBranch도 gitdir:가 UNC면 null을 돌려주고 그 경로로 HEAD를 읽지 않는다", () => {
    const worktreeDir = makeTempDir();
    writeFileSync(join(worktreeDir, ".git"), "gitdir: \\\\host\\share\\x\n");

    expect(readGitBranch(worktreeDir)).toBeNull();
    expect(openSyncCalls).not.toContain(join("\\\\host\\share\\x", "HEAD"));
  });
});

describe("createBranchReader", () => {
  it("30초 안에는 다시 읽지 않고 경로별로 기억한다", () => {
    let calls = 0;
    const read = (cwd: string): string | null => {
      calls++;
      return `branch-for-${cwd}`;
    };
    let now = 0;
    const branchOf = createBranchReader(read, () => now);

    expect(branchOf("/a")).toBe("branch-for-/a");
    expect(branchOf("/a")).toBe("branch-for-/a");
    expect(calls).toBe(1);

    now = 29_999;
    expect(branchOf("/a")).toBe("branch-for-/a");
    expect(calls).toBe(1);

    now = 30_000;
    expect(branchOf("/a")).toBe("branch-for-/a");
    expect(calls).toBe(2);
  });

  it("경로가 다르면 따로 기억한다", () => {
    let calls = 0;
    const read = (cwd: string): string | null => {
      calls++;
      return cwd;
    };
    const branchOf = createBranchReader(read, () => 0);

    expect(branchOf("/a")).toBe("/a");
    expect(branchOf("/b")).toBe("/b");
    expect(calls).toBe(2);
  });

  it("상한(256개) 안에서는 전부 기억한다", () => {
    let calls = 0;
    const read = (cwd: string): string | null => {
      calls++;
      return cwd;
    };
    const branchOf = createBranchReader(read, () => 0);

    for (let i = 0; i < 256; i++) {
      branchOf(`/q${i}`);
    }
    calls = 0;
    for (let i = 0; i < 256; i++) {
      branchOf(`/q${i}`);
    }
    expect(calls).toBe(0);
  });

  it("257번째 cwd를 넣으면 가장 먼저 넣은 cwd가 밀려나 다시 읽힌다", () => {
    let calls = 0;
    const read = (cwd: string): string | null => {
      calls++;
      return cwd;
    };
    const branchOf = createBranchReader(read, () => 0);

    for (let i = 0; i < 256; i++) {
      branchOf(`/p${i}`);
    }
    expect(calls).toBe(256);

    branchOf("/p0");
    expect(calls).toBe(256);

    branchOf("/p256");
    expect(calls).toBe(257);

    branchOf("/p0");
    expect(calls).toBe(258);
  });
});
