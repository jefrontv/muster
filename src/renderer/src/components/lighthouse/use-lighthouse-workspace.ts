// Which project, folder and site a Lighthouse tab's workspace belongs to.
import { useEffect, useMemo } from 'react'
import { useAppStore } from '@/store'
import { findWorktreeById } from '@/store/slices/worktree-helpers'
import { projectToolDataProjectId } from '../../../../shared/project-tool-data-project-id'
import { getRepoIdFromWorktreeId } from '../../../../shared/worktree-id'
import { lighthouseSiteUrl } from './lighthouse-site-url'

const FOLDER_PREFIX = 'folder:'

export type LighthouseWorkspace = {
  /** Null when the workspace's repo or folder has not loaded (or is gone). */
  projectId: string | null
  /** Workspace root, local or on the SSH host; null when unknown. */
  path: string | null
  siteUrl: string | null
}

let sitesRequested = false

export function useLighthouseWorkspace(worktreeId: string): LighthouseWorkspace {
  const repos = useAppStore((s) => s.repos)
  const folderWorkspaces = useAppStore((s) => s.folderWorkspaces)
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const sites = useAppStore((s) => s.sites)

  useEffect(() => {
    // Sites load lazily elsewhere; one fetch per session is enough to prefill URLs.
    if (!sitesRequested && useAppStore.getState().sites.length === 0) {
      sitesRequested = true
      void useAppStore.getState().fetchSites()
    }
  }, [])

  return useMemo(() => {
    const isFolder = worktreeId.startsWith(FOLDER_PREFIX)
    const projectId = projectToolDataProjectId(
      worktreeId,
      repos.map((repo) => repo.id),
      folderWorkspaces
    )
    const path = isFolder
      ? (folderWorkspaces.find((w) => w.id === worktreeId.slice(FOLDER_PREFIX.length))
          ?.folderPath ?? null)
      : (findWorktreeById(worktreesByRepo, worktreeId)?.path ?? null)
    const repoId = isFolder ? null : getRepoIdFromWorktreeId(worktreeId)
    return { projectId, path, siteUrl: lighthouseSiteUrl(sites, { repoId, path }) }
  }, [worktreeId, repos, folderWorkspaces, worktreesByRepo, sites])
}
