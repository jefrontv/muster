// Which SSH connection, if any, a workspace's requests run on.
import type { FolderWorkspace, ProjectGroup, Repo } from '../../shared/types'
import { getRepoIdFromWorktreeId } from '../../shared/worktree-id'

export type RequestHostStore = {
  getRepos: () => Repo[]
  getFolderWorkspaces?: () => FolderWorkspace[]
  getProjectGroups?: () => ProjectGroup[]
}

const FOLDER_PREFIX = 'folder:'

/** Null means this computer. */
export function resolveRequestConnectionId(
  store: RequestHostStore,
  worktreeId: string | null
): string | null {
  if (!worktreeId) {
    return null
  }
  if (worktreeId.startsWith(FOLDER_PREFIX)) {
    const id = worktreeId.slice(FOLDER_PREFIX.length)
    const workspace = store.getFolderWorkspaces?.().find((candidate) => candidate.id === id)
    if (!workspace) {
      return null
    }
    const group = store.getProjectGroups?.().find((g) => g.id === workspace.projectGroupId)
    return workspace.connectionId ?? group?.connectionId ?? null
  }
  const repoId = getRepoIdFromWorktreeId(worktreeId)
  return store.getRepos().find((repo) => repo.id === repoId)?.connectionId ?? null
}
