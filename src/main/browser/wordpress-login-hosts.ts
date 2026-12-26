// The hosts WordPress autofill may fill in, taken from the sites set up in Muster.

import type { Site } from '../../shared/site-types'

/** `https://host` for a live site served over TLS, so a plain-http imitation gets nothing. */
function hostEntries(domain: string, requireHttps: boolean): string[] {
  const trimmed = domain.trim()
  if (!trimmed) {
    return []
  }
  let host: string
  try {
    host = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`).host
  } catch {
    return []
  }
  const twin = host.startsWith('www.') ? host.slice(4) : `www.${host}`
  return [host, twin].map((name) => (requireHttps ? `https://${name}` : name))
}

export function wordPressLoginHosts(
  sites: readonly Pick<Site, 'localDomain' | 'environments'>[]
): string[] {
  const entries = sites.flatMap((site) => [
    ...hostEntries(site.localDomain ?? '', false),
    ...Object.values(site.environments ?? {}).flatMap((environment) => {
      const domain = environment.liveDomain ?? ''
      const isPlainHttp = /^https?:\/\//i.test(domain.trim())
        ? /^http:/i.test(domain.trim())
        : environment.liveDomainProtocol === 'http'
      return hostEntries(domain, !isPlainHttp)
    })
  ])
  return [...new Set(entries)].sort()
}
