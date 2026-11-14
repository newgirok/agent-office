import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBranchReader, locateGit, readGitBranch } from "./git-branch.ts";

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
});
