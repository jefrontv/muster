// Which project and workspace an agent's Requests or Lighthouse call belongs to, from its env and cwd.
import { normalizeRuntimePathForComparison } from '../../shared/cross-platform-path'
import { pagesScopeKeyForRepo } from '../../shared/project-pages-space-key'
import { projectToolDataProjectId } from '../../shared/project-tool-data-project-id'

export type ProjectToolAgentSource = {
  cwd: string
  /** Shown as the author of notes and summaries. */
  agent: string
  /** ORCA_WORKTREE_ID of the agent's terminal, when Muster started it. */
  worktreeId: string | null
}

export type ProjectToolWorkspaces = {
  repos: readonly { id: string; path: string }[]
  worktrees: readonly { id: string; path: string }[]
  folderWorkspaces: readonly {
    id: string
    projectGroupId: string
    folderPath: string
    isArchived?: boolean
  }[]
}

export type ProjectToolCaller = {
  projectId: string | null
  /** Where a tab can open; null when only the project is known. */
  worktreeId: string | null
}

function containsPath(parent: string, child: string): boolean {
  const root = normalizeRuntimePathForComparison(parent)
  const path = normalizeRuntimePathForComparison(child)
  return path === root || path.startsWith(root.endsWith('/') ? root : `${root}/`)
}

export function resolveProjectToolCaller(
  source: Pick<ProjectToolAgentSource, 'cwd' | 'worktreeId'>,
  workspaces: ProjectToolWorkspaces
): ProjectToolCaller {
  const repoIds = workspaces.repos.map((repo) => repo.id)
  const projectOf = (worktreeId: string): string | null =>
    projectToolDataProjectId(worktreeId, repoIds, workspaces.folderWorkspaces)
  if (source.worktreeId) {
    const projectId = projectOf(source.worktreeId)
    if (projectId) {
      return { projectId, worktreeId: source.worktreeId }
    }
  }
  const cwd = source.cwd.trim()
  if (!cwd) {
    return { projectId: null, worktreeId: null }
  }
  // Longest path first, so a nested worktree wins over the checkout that holds it.
  const candidates = [
    ...workspaces.worktrees.map((worktree) => ({ id: worktree.id, path: worktree.path })),
    ...workspaces.folderWorkspaces
      .filter((workspace) => !workspace.isArchived)
      .map((workspace) => ({ id: `folder:${workspace.id}`, path: workspace.folderPath }))
  ]
    .filter((candidate) => candidate.path && containsPath(candidate.path, cwd))
    .sort((left, right) => right.path.length - left.path.length)
  for (const candidate of candidates) {
    const projectId = projectOf(candidate.id)
    if (projectId) {
      return { projectId, worktreeId: candidate.id }
    }
  }
  const repo = workspaces.repos
    .filter((entry) => entry.path && containsPath(entry.path, cwd))
    .sort((left, right) => right.path.length - left.path.length)[0]
  return { projectId: repo ? pagesScopeKeyForRepo(repo.id) : null, worktreeId: null }
}
