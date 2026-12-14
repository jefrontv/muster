// Tells the window when a lock appears or lifts, whichever process wrote it (the MCP server is a
// separate process, so an in-memory event would miss its locks).

import { watch, type FSWatcher } from 'node:fs'
import path from 'node:path'
import type { SiteEnvironmentLock } from '../../shared/site-environment-lock-types'
import type { SiteEnvironmentLockStore } from './site-environment-lock-store'

const DEBOUNCE_MS = 150

export type SiteEnvironmentLockWatcherHandlers = {
  onLocked: (lock: SiteEnvironmentLock) => void
  onSitesChanged: (siteIds: readonly string[]) => void
}

function lockIdentity(lock: SiteEnvironmentLock): string {
  return JSON.stringify([lock.siteId, lock.environment, lock.lockedAt])
}

export function watchSiteEnvironmentLocks(
  store: SiteEnvironmentLockStore,
  handlers: SiteEnvironmentLockWatcherHandlers
): () => void {
  let known = new Map(store.listLocks().map((lock) => [lockIdentity(lock), lock]))
  let timer: NodeJS.Timeout | undefined
  const fileName = path.basename(store.filePath)

  const diff = (): void => {
    const next = new Map(store.listLocks().map((lock) => [lockIdentity(lock), lock]))
    const changedSites = new Set<string>()
    for (const [identity, lock] of next) {
      if (!known.has(identity)) {
        changedSites.add(lock.siteId)
        handlers.onLocked(lock)
      }
    }
    for (const [identity, lock] of known) {
      if (!next.has(identity)) {
        changedSites.add(lock.siteId)
      }
    }
    known = next
    if (changedSites.size > 0) {
      handlers.onSitesChanged([...changedSites])
    }
  }

  let watcher: FSWatcher | null = null
  try {
    // Why the directory: writes land by rename, which detaches a watcher bound to the old file.
    watcher = watch(path.dirname(store.filePath), (_event, changed) => {
      if (changed !== null && changed.toString() !== fileName) {
        return
      }
      clearTimeout(timer)
      timer = setTimeout(diff, DEBOUNCE_MS)
    })
  } catch (error) {
    console.warn('[sites] could not watch SSH lock file', error)
  }

  return () => {
    clearTimeout(timer)
    watcher?.close()
  }
}
