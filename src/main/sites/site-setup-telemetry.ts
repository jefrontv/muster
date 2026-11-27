import { track } from '../telemetry/client'

type SetupResult = 'ok' | 'failed' | 'cancelled'
type CloneProvider = 'github' | 'bitbucket' | 'gitlab' | 'other' | 'none'

/** Reduces a clone URL to its host family; the URL itself never leaves this function. */
export function cloneProviderOf(cloneUrl: string | null | undefined): CloneProvider {
  const url = cloneUrl?.trim().toLowerCase() ?? ''
  if (!url) {
    return 'none'
  }
  for (const provider of ['github', 'bitbucket', 'gitlab'] as const) {
    if (new RegExp(`(^|[@./])${provider}\\.(org|com)[:/]`).test(url)) {
      return provider
    }
  }
  return 'other'
}

export function trackSiteSetupStarted(): void {
  track('site_setup_started', { entry: 'deep_link' })
}

export function trackSiteSetupFinished(result: SetupResult, cloneUrl?: string | null): void {
  track('site_setup_finished', { result, clone_provider: cloneProviderOf(cloneUrl) })
}
