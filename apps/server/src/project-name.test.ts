import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { projectNameOf, repoNameAt, worktreeRepoName } from "./project-name.ts";

/**
 * 고치기 전 코드로 이 테스트 파일을 돌릴 때도 UNC 꼴 경로가 실제 네트워크로 나가지 않도록
 * ENOENT로만 흉내 낸다(git-branch.test.ts와 같은 안전장치 — 자세한 설명은 그곳에 있다).
 */
const UNC_LIKE_PATTERN = /^[\\/]{2}/;

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    statSync: (...args: Parameters<typeof actual.statSync>) => {
      const target = String(args[0]);
      if (UNC_LIKE_PATTERN.test(target)) {
        const error = new Error("ENOENT (test stub)") as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      return actual.statSync(...args);
    },
  };
});

const dirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "agent-office-project-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("worktreeRepoName", () => {
  it("<저장소>/.claude/worktrees/<이름> 꼴이면 <저장소> 이름(①)", () => {
    expect(
      worktreeRepoName(
        "C:\\w\\agent-office\\.claude\\worktrees\\stage-4",
      ),
    ).toBe("agent-office");
  });

  it("POSIX 구분자, worktree 하위 폴더에서 일해도 저장소 이름", () => {
    expect(worktreeRepoName("/home/u/repo/.claude/worktrees/wt/apps/web")).toBe(
      "repo",
    );
  });

  it(".Claude·Worktrees 대소문자 변형도 잡는다", () => {
    expect(worktreeRepoName("C:\\r\\.Claude\\Worktrees\\a")).toBe("r");
  });

  it("worktrees 뒤에 조각이 없으면 ①이 아니다(null)", () => {
    expect(worktreeRepoName("/r/.claude/worktrees")).toBeNull();
  });

  it(".claude/worktrees가 없으면 null", () => {
    expect(worktreeRepoName("/r/apps/web")).toBeNull();
  });
});

describe("repoNameAt", () => {
  it("보통 .git 폴더 → 루트 이름", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));
    expect(repoNameAt(repo)).toBe(basename(repo));
  });

  it("하위 폴더 cwd → 루트 이름", () => {
    const repo = makeTempDir();
    mkdirSync(join(repo, ".git"));
    const nested = join(repo, "a", "b");
    mkdirSync(nested, { recursive: true });
    expect(repoNameAt(nested)).toBe(basename(repo));
  });

  it("worktree .git 파일(gitdir: 슬래시) → <X> 이름", () => {
    const root = makeTempDir();
    const mainRepo = join(root, "main-repo");
    const worktreeGitDir = join(mainRepo, ".git", "worktrees", "wt1");
    mkdirSync(worktreeGitDir, { recursive: true });
    const worktreeDir = join(root, "worktree");
    mkdirSync(worktreeDir);
    const posixGitDir = worktreeGitDir.split("\\").join("/");
    writeFileSync(join(worktreeDir, ".git"), `gitdir: ${posixGitDir}\n`);

    expect(repoNameAt(worktreeDir)).toBe("main-repo");
  });

  it("worktree .git 파일(gitdir: 역슬래시) → <X> 이름", () => {
    const root = makeTempDir();
    const mainRepo = join(root, "main-repo");
    const worktreeGitDir = join(mainRepo, ".git", "worktrees", "wt1");
    mkdirSync(worktreeGitDir, { recursive: true });
    const worktreeDir = join(root, "worktree");
    mkdirSync(worktreeDir);
    writeFileSync(join(worktreeDir, ".git"), `gitdir: ${worktreeGitDir}\n`);

    expect(repoNameAt(worktreeDir)).toBe("main-repo");
  });

  it("superpowers 꼴(<X>/.worktrees/feat)에 같은 .git 파일 → <X> 이름", () => {
    const root = makeTempDir();
    const mainRepo = join(root, "main-repo");
    const worktreeGitDir = join(mainRepo, ".git", "worktrees", "wt1");
    mkdirSync(worktreeGitDir, { recursive: true });
    const worktreeDir = join(root, ".worktrees", "feat");
    mkdirSync(worktreeDir, { recursive: true });
    writeFileSync(join(worktreeDir, ".git"), `gitdir: ${worktreeGitDir}\n`);

    expect(repoNameAt(worktreeDir)).toBe("main-repo");
  });

  it("서브모듈 꼴(gitdir: ../.git/modules/sub) → .git 파일이 있는 폴더 이름", () => {
    const root = makeTempDir();
    const gitModulesDir = join(root, ".git", "modules", "sub");
    mkdirSync(gitModulesDir, { recursive: true });
    const submoduleDir = join(root, "sub");
    mkdirSync(submoduleDir);
    writeFileSync(join(submoduleDir, ".git"), "gitdir: ../.git/modules/sub\n");

    const result = repoNameAt(submoduleDir);
    expect(result).toBe(basename(submoduleDir));
    expect(result).not.toBe("modules");
  });

  it("git이 없으면 null", () => {
    const dir = makeTempDir();
    expect(repoNameAt(dir)).toBeNull();
  });
});

describe("projectNameOf", () => {
  it("①이 ②보다 먼저다", () => {
    expect(
      projectNameOf(
        "C:\\w\\agent-office\\.claude\\worktrees\\stage-4",
        () => "x",
      ),
    ).toBe("agent-office");
  });

  it("①이 없으면 ②(repoName)를 쓴다", () => {
    expect(projectNameOf("/r/apps/web", () => "r")).toBe("r");
  });

  it("①·②가 둘 다 없으면 ③ cwd의 마지막 조각(끝 구분자 포함)", () => {
    expect(projectNameOf("/r/apps/web/", () => null)).toBe("web");
  });

  it("repoName이 비밀값 꼴을 돌려주면 결과에 원문이 없다", () => {
    const secretToken = "ghp_" + "a".repeat(40);
    const result = projectNameOf("/r/apps/web", () => secretToken);
    expect(result).not.toContain(secretToken);
  });

  it("UNC cwd면 repoNameAt(②)도 fs 없이 null이라 ③ 마지막 폴더 이름을 쓴다", () => {
    expect(projectNameOf("\\\\host\\share\\project\\sub", repoNameAt)).toBe(
      "sub",
    );
  });
});
