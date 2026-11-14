/**
 * 프로젝트 이름 계산 — 설계 §3.1.
 *
 * `cwd`에서 "프로젝트"(저장소) 이름을 아래 순서로 처음 맞는 것을 쓴다.
 *   ① 경로 조각에 `<저장소>/.claude/worktrees/<이름>` 꼴이 끼어 있으면 `<저장소>` 이름
 *      (이 저장소가 쓰는 worktree 작업 구조 — 세션의 `cwd`가 그 안 어디든 같은 이름이 된다).
 *   ② `.git`을 위로 찾은 결과(worktree면 `gitdir: <X>/.git/worktrees/<이름>`의 `<X>`,
 *      다른 도구가 만든 worktree 위치도 같은 식으로 잡힌다) 저장소 이름.
 *   ③ `cwd`의 마지막 조각(지금까지의 동작).
 * 어느 쪽이든 `redactAndTruncate`를 거친 뒤 화면으로 나간다(S4).
 */

import { locateGit } from "./git-branch.ts";
import { redactAndTruncate } from "./redact.ts";

/** `/`·`\` 둘 다 구분자로 보고 빈 조각은 버린다. */
function splitSegments(path: string): string[] {
  return path.split(/[\\/]/).filter((segment) => segment.length > 0);
}

/** `path`의 마지막 조각. 조각이 하나도 없으면(빈 문자열 등) `path` 그대로. */
function lastSegmentOf(path: string): string {
  const segments = splitSegments(path);
  return segments[segments.length - 1] ?? path;
}

/**
 * 경로 조각에서 `.claude` 다음이 `worktrees`이고 그 뒤에 조각이 하나 이상 있는 **마지막**
 * 자리를 찾는다(`.claude`는 대소문자 무시). 그 자리의 `.claude` 바로 앞 조각을 돌려준다.
 * 그런 자리가 없으면(앞 조각이 없는 경우 포함) `null`.
 */
export function worktreeRepoName(cwd: string): string | null {
  const segments = splitSegments(cwd);
  let matchIndex = -1;
  // i >= 1이어야 ".claude" 바로 앞 조각이 있고, i + 2 < length여야 "worktrees" 뒤에 조각이
  // 하나 이상 있다. 뒤에서부터가 아니라 앞에서부터 돌며 마지막으로 찾은 자리를 덮어쓴다.
  for (let i = 1; i + 1 < segments.length; i++) {
    const isClaudeDir = segments[i]?.toLowerCase() === ".claude";
    const isWorktrees = segments[i + 1]?.toLowerCase() === "worktrees";
    const hasTrailingSegment = i + 2 < segments.length;
    if (isClaudeDir && isWorktrees && hasTrailingSegment) {
      matchIndex = i;
    }
  }
  return matchIndex === -1 ? null : (segments[matchIndex - 1] ?? null);
}

/**
 * `locateGit(cwd)`의 결과에서 저장소 이름을 뽑는다. `gitDir`이 `<X>/.git/worktrees/<이름>`
 * 꼴(구분자 섞임 허용, `.git` 대소문자 무시)이면 `<X>`의 마지막 조각, 아니면 `.git`이 있는
 * 폴더(`dir`)의 마지막 조각 — 서브모듈(`gitdir: ../.git/modules/x`)처럼 꼴이 다르면 이쪽이다.
 * `.git`을 못 찾으면 `null`.
 */
export function repoNameAt(cwd: string): string | null {
  const location = locateGit(cwd);
  if (location === null) {
    return null;
  }
  const gitSegments = splitSegments(location.gitDir);
  const n = gitSegments.length;
  const isWorktreeGitDir =
    n >= 3 &&
    gitSegments[n - 3]?.toLowerCase() === ".git" &&
    gitSegments[n - 2] === "worktrees";
  if (isWorktreeGitDir) {
    const repoSegments = gitSegments.slice(0, n - 3);
    return repoSegments[repoSegments.length - 1] ?? null;
  }
  return lastSegmentOf(location.dir);
}

/**
 * `cwd`의 "프로젝트"(저장소) 이름 — 설계 §3.1 ①→③ 순서로 처음 맞는 것을 `redactAndTruncate`
 * 로 가린 뒤 자른다. `repoName`은 ②를 주입받는다(보통 `repoNameAt`을 30초 캐시 판으로 감싼
 * 것) — 테스트에서는 파일을 읽지 않는 가짜를 넣을 수 있다.
 */
export function projectNameOf(
  cwd: string,
  repoName: (cwd: string) => string | null,
): string {
  const name = worktreeRepoName(cwd) ?? repoName(cwd) ?? lastSegmentOf(cwd);
  return redactAndTruncate(name);
}
