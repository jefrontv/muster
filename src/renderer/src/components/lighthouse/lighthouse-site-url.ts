// The Muster Sites URL to prefill for a workspace's Lighthouse test.
import { normalizeRuntimePathForComparison } from '../../../../shared/cross-platform-path'
import type { SiteSummary } from '../../../../shared/site-types'

type SiteFields = Pick<
  SiteSummary['site'],
  'path' | 'repoId' | 'localDomain' | 'activeEnvironment' | 'environments'
>

function domainUrl(domain: string, protocol: 'http' | 'https'): string | null {
  const trimmed = domain.trim()
  if (!trimmed) {
    return null
  }
  return trimmed.includes('://') ? trimmed : `${protocol}://${trimmed}`
}

/** The active environment's domain first, else the local domain; null when no site owns the workspace. */
export function lighthouseSiteUrl(
  sites: readonly { site: SiteFields }[],
  workspace: { repoId: string | null; path: string | null }
): string | null {
  const target = workspace.path ? normalizeRuntimePathForComparison(workspace.path) : null
  const match = sites.find(
    ({ site }) =>
      (workspace.repoId !== null && site.repoId === workspace.repoId) ||
      (target !== null &&
        site.path !== '' &&
        normalizeRuntimePathForComparison(site.path) === target)
  )
  if (!match) {
    return null
  }
  const env = match.site.environments[match.site.activeEnvironment]
  return (
    (env ? domainUrl(env.liveDomain, env.liveDomainProtocol) : null) ??
    domainUrl(match.site.localDomain, 'http')
  )
}
