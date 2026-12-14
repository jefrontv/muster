// Lets a toast open the Sites page on one environment; the detail panel owns which env is viewed.

type FocusListener = (siteId: string, environment: string) => void

const listeners = new Set<FocusListener>()
let pending: { siteId: string; environment: string } | null = null

export function requestSiteEnvironmentFocus(siteId: string, environment: string): void {
  pending = { siteId, environment }
  for (const listener of listeners) {
    listener(siteId, environment)
  }
}

/** Delivers a request made before the panel mounted, then every later one. */
export function subscribeSiteEnvironmentFocus(listener: FocusListener): () => void {
  listeners.add(listener)
  if (pending) {
    listener(pending.siteId, pending.environment)
  }
  return () => listeners.delete(listener)
}

export function clearSiteEnvironmentFocus(): void {
  pending = null
}
