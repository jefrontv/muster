// Shared helpers for the sites IPC surface. Handlers never throw across the bridge — they return
// a tagged union so the renderer branches instead of catching, matching the house pattern
// (src/main/ipc/ephemeral-vm.ts). The result type itself lives in shared/ because the preload
// type surface is compiled into the browser project and must not reach into main.

import type { Site, SiteFailureCode, SiteResult } from '../../shared/site-types'
import type { Store } from '../persistence'

export type { SiteResult }

export function failure(error: unknown): { ok: false; error: string; code?: SiteFailureCode } {
  const message = error instanceof Error ? error.message : String(error)
  // Why: matched by value so this module needn't import the secret store (and persistence).
  const code = (error as { code?: unknown } | null)?.code
  return code === 'secret-storage-unavailable'
    ? { ok: false, error: message, code }
    : { ok: false, error: message }
}

export function requireSite(store: Store, siteId: string): Site {
  const site = store.getSite(siteId)
  if (!site) {
    throw new Error(`Unknown site: ${siteId}`)
  }
  return site
}
