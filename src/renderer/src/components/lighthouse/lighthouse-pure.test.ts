import { describe, expect, it } from 'vitest'
import {
  lighthouseExportFileName,
  lighthouseUrlKey,
  normalizeLighthouseUrl,
  runsForUrl
} from './lighthouse-runs'
import { groupLighthouseAudits } from './lighthouse-audit-groups'
import { lighthouseSiteUrl } from './lighthouse-site-url'
import { SAMPLE_OVERVIEW, SAMPLE_RUN } from '../../../../shared/lighthouse-export-fixture'

describe('lighthouse runs', () => {
  it('normalizes URLs and assumes https', () => {
    expect(normalizeLighthouseUrl('example.com')).toBe('https://example.com/')
    expect(normalizeLighthouseUrl(' http://localhost:3000/a ')).toBe('http://localhost:3000/a')
    expect(normalizeLighthouseUrl('ftp://example.com')).toBeNull()
    expect(normalizeLighthouseUrl('')).toBeNull()
    expect(normalizeLighthouseUrl('not a url')).toBeNull()
  })

  it('matches runs for a URL, newest first', () => {
    const runs = [
      { ...SAMPLE_RUN, id: 'a', url: 'https://Example.com', startedAt: 1 },
      { ...SAMPLE_RUN, id: 'b', url: 'https://example.com/', startedAt: 3 },
      { ...SAMPLE_RUN, id: 'c', url: 'https://other.com/', startedAt: 2 }
    ]
    expect(lighthouseUrlKey('https://Example.com')).toBe(lighthouseUrlKey('https://example.com/'))
    expect(runsForUrl(runs, 'example.com').map((run) => run.id)).toEqual(['b', 'a'])
    expect(runsForUrl(runs, undefined).map((run) => run.id)).toEqual(['b', 'c', 'a'])
  })

  it('names export files safely', () => {
    const name = lighthouseExportFileName({ ...SAMPLE_RUN, url: 'http://localhost:8080/x' }, 'html')
    expect(name).toMatch(/^localhost_8080-mobile-\d{4}-\d{2}-\d{2}-\d{4}\.html$/)
  })
})

describe('groupLighthouseAudits', () => {
  it('groups by category then status, skipping empty groups', () => {
    const grouped = groupLighthouseAudits(SAMPLE_OVERVIEW.audits, SAMPLE_RUN.categories)
    expect(grouped.map((entry) => entry.category)).toEqual(['performance', 'accessibility', 'seo'])
    const accessibility = grouped.find((entry) => entry.category === 'accessibility')
    expect(accessibility?.groups.map((group) => group.id)).toEqual(['failed', 'passed', 'other'])
    const performance = grouped.find((entry) => entry.category === 'performance')
    expect(performance?.groups.map((group) => group.id)).toEqual(['failed', 'warnings'])
  })

  it('only lists categories the run covered', () => {
    expect(
      groupLighthouseAudits(SAMPLE_OVERVIEW.audits, ['seo']).map((entry) => entry.category)
    ).toEqual(['seo'])
  })
})

describe('lighthouseSiteUrl', () => {
  const site = {
    path: '/Users/me/Sites/acme',
    repoId: 'repo-1',
    localDomain: 'acme.local',
    activeEnvironment: 'dev',
    environments: {
      dev: { liveDomain: 'dev.acme.com', liveDomainProtocol: 'https' as const }
    }
  }
  const sites = [{ site }] as unknown as Parameters<typeof lighthouseSiteUrl>[0]

  it('prefers the active environment domain', () => {
    expect(lighthouseSiteUrl(sites, { repoId: 'repo-1', path: null })).toBe('https://dev.acme.com')
  })

  it('falls back to the local domain and matches by path', () => {
    const local = [{ site: { ...site, repoId: null, environments: {} } }] as unknown as Parameters<
      typeof lighthouseSiteUrl
    >[0]
    expect(lighthouseSiteUrl(local, { repoId: null, path: '/Users/me/Sites/acme/' })).toBe(
      'http://acme.local'
    )
  })

  it('returns null when no site owns the workspace', () => {
    expect(lighthouseSiteUrl(sites, { repoId: 'repo-2', path: '/elsewhere' })).toBeNull()
  })
})
