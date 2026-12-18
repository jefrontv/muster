// A folder project can point Source Control at a repo inside it, e.g. the theme of a WordPress
// site whose docroot is not under git.

import { hasGitFeatures } from './repo-kind'
import type { Repo } from './types'

type SourceControlRepo = Pick<Repo, 'kind' | 'gitBacked' | 'gitSubpath'>

/**
 * Relative and forward-slash. '' records "no repo here", so the scan does not run again.
 * Null when the value could escape the project: absolute, a drive letter, or any `..`.
 */
export function normalizeGitSubpath(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const slashed = value.trim().replace(/\\/g, '/')
  if (slashed.startsWith('/') || /^[a-zA-Z]:/.test(slashed)) {
    return null
  }
  const segments = slashed.split('/').filter((segment) => segment !== '' && segment !== '.')
  if (segments.includes('..')) {
    return null
  }
  return segments.join('/')
}

/** Set only on a folder project that has no git root of its own. */
export function getActiveGitSubpath(repo: SourceControlRepo | null | undefined): string | null {
  if (!repo || hasGitFeatures(repo)) {
    return null
  }
  return typeof repo.gitSubpath === 'string' && repo.gitSubpath.length > 0 ? repo.gitSubpath : null
}

/** Source Control applies: a git project, a git-backed folder, or a folder pointed at a repo inside it. */
export function hasSourceControl(repo: SourceControlRepo): boolean {
  return hasGitFeatures(repo) || getActiveGitSubpath(repo) !== null
}

/** The folder Source Control runs git in for this workspace. */
export function getSourceControlRoot(
  repo: SourceControlRepo | null | undefined,
  worktreePath: string | null
): string | null {
  const subpath = getActiveGitSubpath(repo)
  if (!worktreePath || subpath === null) {
    return worktreePath
  }
  const separator = worktreePath.includes('\\') && !worktreePath.includes('/') ? '\\' : '/'
  return `${worktreePath.replace(/[\\/]+$/, '')}${separator}${subpath.split('/').join(separator)}`
}

/** Turns a path relative to the git root into one relative to the project root. */
export function getSourceControlPathPrefix(repo: SourceControlRepo | null | undefined): string {
  const subpath = getActiveGitSubpath(repo)
  return subpath === null ? '' : `${subpath}/`
}
