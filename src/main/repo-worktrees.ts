import type { GitWorktreeInfo, Repo } from '../shared/types'
import { readFolderGitHead } from './git/folder-git-head'
import { listWorktrees } from './git/worktree'
import { isFolderRepo } from '../shared/repo-kind'
import { getSshGitProvider } from './providers/ssh-git-dispatch'
import { areWorktreePathsEqual } from './ipc/worktree-logic'
import { getActiveGitSubpath, getSourceControlRoot } from '../shared/source-control-root'

type LocalRepoWorktreeListOptions = {
  wslDistro?: string
  signal?: AbortSignal
  /** Local git only; SSH providers keep their own caching. */
  reuseRecentScanMs?: number
}

function hasLocalRepoWorktreeListOptions(options: LocalRepoWorktreeListOptions | undefined) {
  return (
    options?.wslDistro !== undefined ||
    options?.signal !== undefined ||
    options?.reuseRecentScanMs !== undefined
  )
}

export function isRepoRoot(repos: Repo[], resolvedTarget: string): boolean {
  return repos.some(
    (repo) =>
      !repo.connectionId &&
      (areWorktreePathsEqual(repo.path, resolvedTarget) ||
        // A folder project's chosen nested repo is git's root for Source Control.
        (getActiveGitSubpath(repo) !== null &&
          areWorktreePathsEqual(getSourceControlRoot(repo, repo.path) ?? '', resolvedTarget)))
  )
}

export function createFolderWorktree(repo: Repo): GitWorktreeInfo {
  return {
    path: repo.path,
    ...readFolderGitHead(repo),
    isBare: false,
    // Why: folder mode has no linked worktree graph. Treat the folder itself
    // as the single primary worktree so the rest of Orca's worktree-first UI
    // can keep using one stable workspace identity.
    isMainWorktree: true
  }
}

export async function listRepoWorktrees(
  repo: Repo,
  options?: LocalRepoWorktreeListOptions
): Promise<GitWorktreeInfo[]> {
  if (isFolderRepo(repo)) {
    return [createFolderWorktree(repo)]
  }
  if (repo.connectionId) {
    const provider = getSshGitProvider(repo.connectionId)
    // Why: runtime worktree resolution can run before SSH providers have
    // reattached during startup. Return empty instead of falling back to
    // local git against a server path.
    return provider ? await provider.listWorktrees(repo.path) : []
  }
  return hasLocalRepoWorktreeListOptions(options)
    ? await listWorktrees(repo.path, options)
    : await listWorktrees(repo.path)
}
