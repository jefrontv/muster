// Which project a workspace's Requests and Lighthouse data belongs to.
import {
  isPagesScopeKey,
  pagesScopeKeyForProjectGroup,
  pagesScopeKeyForRepo
} from './project-pages-space-key'
import { getRepoIdFromWorktreeId } from './worktree-id'

const FOLDER_WORKSPACE_PREFIX = 'folder:'

// Same key as Pages (repo:<repoId>, or group:<projectGroupId> for folder workspaces): stable across worktrees and what agent tools already resolve.
export function projectToolDataProjectId(
  worktreeId: string,
  repoIds: readonly string[],
  folderWorkspaces: readonly { id: string; projectGroupId: string }[]
): string | null {
  if (worktreeId.startsWith(FOLDER_WORKSPACE_PREFIX)) {
    const folderId = worktreeId.slice(FOLDER_WORKSPACE_PREFIX.length)
    const workspace = folderWorkspaces.find((candidate) => candidate.id === folderId)
    return workspace ? pagesScopeKeyForProjectGroup(workspace.projectGroupId) : null
  }
  const repoId = getRepoIdFromWorktreeId(worktreeId)
  return repoIds.includes(repoId) ? pagesScopeKeyForRepo(repoId) : null
}

export function isProjectToolDataProjectId(value: unknown): value is string {
  return isPagesScopeKey(value)
}
