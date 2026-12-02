// Shared fixtures for the agent Requests and Lighthouse tests.
import type { LighthouseRunRecord } from '../../shared/lighthouse-types'
import type { LighthouseOverview } from '../../shared/lighthouse-overview-types'

export const METRICS: NonNullable<LighthouseRunRecord['metrics']> = {
  lcp: { value: 2100.4, score: 0.8 },
  cls: { value: 0.01234, score: 1 },
  tbt: { value: 120, score: 0.9 },
  fcp: { value: 900, score: 1 },
  si: { value: 1500, score: 0.95 }
}

export function runRecord(overrides: Partial<LighthouseRunRecord> = {}): LighthouseRunRecord {
  return {
    id: 'run-1',
    projectId: 'repo:repo-1',
    url: 'https://example.com/',
    device: 'mobile',
    categories: ['performance', 'seo'],
    status: 'running',
    startedAt: 1_000,
    browser: 'chrome',
    scores: {},
    metrics: null,
    reportFile: null,
    ...overrides
  }
}

export function overviewFor(run: LighthouseRunRecord): LighthouseOverview {
  return {
    run,
    lighthouseVersion: '12.0.0',
    finalUrl: run.url,
    warnings: [],
    insights: [
      {
        id: 'images',
        kind: 'images',
        severity: 'low',
        title: 'Compress images',
        detail: 'Two images are large.',
        auditIds: ['uses-optimized-images'],
        savingsBytes: 204_800
      },
      {
        id: 'lcp',
        kind: 'lcp',
        severity: 'high',
        title: 'LCP image loads late',
        detail: 'The hero image is discovered late.',
        auditIds: ['largest-contentful-paint-element'],
        savingsMs: 840.6
      }
    ],
    lcp: { element: { selector: 'img.hero' }, phases: [] },
    thirdParty: [],
    comparison: null,
    audits: []
  }
}
