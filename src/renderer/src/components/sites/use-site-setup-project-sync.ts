// Puts the setup's checkout in the sidebar as soon as the run knows it, so a step that fails later
// (usually Import) still leaves a project the user can open.

import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store'

/** Refetches projects and quietly adds `path` if it still isn't one. Never switches project. */
export async function syncSiteSetupProject(path: string): Promise<void> {
  // The setup clone registers the repo in main; the renderer only sees it after a refetch.
  await useAppStore.getState().fetchRepos()
  let repo = useAppStore.getState().repos.find((entry) => entry.path === path)
  if (!repo) {
    // Direct IPC, not addRepoPath: no "Project added" toast or non-git prompt over the dialog.
    let added = await window.api.repos.add({ path, kind: 'git' })
    if ('error' in added && added.error.includes('Not a valid git repository')) {
      added = await window.api.repos.add({ path, kind: 'folder' })
    }
    if ('error' in added) {
      console.warn('[site-setup] could not add project', path, added.error)
      return
    }
    await useAppStore.getState().fetchRepos()
    repo = useAppStore.getState().repos.find((entry) => entry.path === path) ?? added.repo
  }
  await useAppStore.getState().fetchWorktrees(repo.id)
}

/** Syncs once per path, and only after the run has started (the user's consent). */
export function useSiteSetupProjectSync(path: string, started: boolean): void {
  const syncedRef = useRef('')
  useEffect(() => {
    if (!started || path.length === 0 || syncedRef.current === path) {
      return
    }
    syncedRef.current = path
    void syncSiteSetupProject(path).catch((error) => {
      console.warn('[site-setup] project sync failed', error)
    })
  }, [path, started])
}
