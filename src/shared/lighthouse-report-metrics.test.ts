import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLighthouseReport, type LighthouseReportJson } from './lighthouse-report-json'
import {
  compareLighthouseRuns,
  findPreviousLighthouseRun,
  lighthouseLcpBreakdown,
  lighthouseMetricsFromReport,
  lighthouseScoresFromReport,
  lighthouseThirdParty
} from './lighthouse-report-metrics'
import type { LighthouseRunRecord } from './lighthouse-types'

const bbc = parseLighthouseReport(
  readFileSync(join(__dirname, '__fixtures__', 'lighthouse-bbc-mobile.json'), 'utf8')
) as LighthouseReportJson

function run(overrides: Partial<LighthouseRunRecord>): LighthouseRunRecord {
  return {
    id: 'r',
    projectId: 'repo:abc',
    url: 'https://example.com/',
    device: 'mobile',
    categories: ['performance', 'seo'],
    status: 'done',
    startedAt: 100,
    finishedAt: 200,
    browser: 'chrome',
    scores: {},
    metrics: null,
    reportFile: 'r.json',
    ...overrides
  }
}

describe('scores and metrics', () => {
  it('reads the requested category scores and the vitals', () => {
    expect(lighthouseScoresFromReport(bbc, ['performance', 'seo'])).toEqual({
      performance: 0.33,
      seo: 1
    })
    const metrics = lighthouseMetricsFromReport(bbc)
    expect(Math.round(metrics?.lcp.value ?? 0)).toBe(9613)
    expect(metrics?.cls.score).toBe(0.96)
    expect(metrics?.inp).toBeUndefined()
  })

  it('returns null metrics when performance did not run', () => {
    expect(lighthouseMetricsFromReport({ ...bbc, audits: {} })).toBeNull()
  })
})

describe('parseLighthouseReport', () => {
  it('rejects text that is not a Lighthouse result', () => {
    expect(parseLighthouseReport('{')).toBeNull()
    expect(parseLighthouseReport('{"audits": []}')).toBeNull()
  })
})

describe('lighthouseLcpBreakdown', () => {
  it('reads the Lighthouse 12+ subparts and element', () => {
    const lcp = lighthouseLcpBreakdown(bbc)
    expect(lcp?.element?.nodeLabel).toBe('Warren Buffett')
    expect(lcp?.phases.find((phase) => phase.id === 'load-delay')?.ms).toBe(356)
  })

  it('reads the older largest-contentful-paint-element phases', () => {
    const lcp = lighthouseLcpBreakdown({
      lighthouseVersion: '11.0.0',
      categories: {},
      audits: {
        'largest-contentful-paint-element': {
          id: 'largest-contentful-paint-element',
          title: 'LCP element',
          score: 0,
          scoreDisplayMode: 'metricSavings',
          details: {
            type: 'list',
            items: [
              { type: 'table', items: [{ node: { type: 'node', selector: 'h1.hero' } }] },
              {
                type: 'table',
                items: [
                  { phase: 'TTFB', timing: 600.4 },
                  { phase: 'Render Delay', timing: 1200 }
                ]
              }
            ]
          }
        }
      }
    })
    expect(lcp).toEqual({
      element: { selector: 'h1.hero' },
      phases: [
        { id: 'ttfb', label: 'Time to first byte', ms: 600 },
        { id: 'render-delay', label: 'Element render delay', ms: 1200 }
      ]
    })
  })
})

describe('lighthouseThirdParty', () => {
  it('leaves out first-party entities and sorts by main-thread time', () => {
    const entries = lighthouseThirdParty(bbc)
    expect(entries.some((entry) => entry.entity === 'bbc.com')).toBe(false)
    expect(entries[0].entity).toBe('bbci.co.uk')
    expect(entries[1]).toMatchObject({ entity: 'DoubleVerify', mainThreadMs: 255 })
  })
})

describe('comparison', () => {
  const current = run({
    id: 'now',
    startedAt: 1000,
    finishedAt: 1100,
    scores: { performance: 0.8 }
  })

  it('picks the latest earlier finished run of the same URL and device', () => {
    const runs = [
      run({ id: 'old', finishedAt: 300 }),
      run({ id: 'newer', finishedAt: 500, url: 'https://example.com#top' }),
      run({ id: 'desktop', finishedAt: 600, device: 'desktop' }),
      run({ id: 'failed', finishedAt: 700, status: 'failed' }),
      run({ id: 'other', finishedAt: 800, url: 'https://example.org/' }),
      run({ id: 'later', startedAt: 1050, finishedAt: 1200 }),
      current
    ]
    expect(findPreviousLighthouseRun(runs, current)?.id).toBe('newer')
    expect(findPreviousLighthouseRun([current], current)).toBeNull()
  })

  it('reports score and metric deltas, null where a side is missing', () => {
    const previous = run({
      id: 'before',
      scores: { performance: 0.5, seo: 0.9 },
      metrics: {
        lcp: { value: 4000, score: 0.2 },
        cls: { value: 0.1, score: 0.9 },
        tbt: { value: 300, score: 0.7 },
        fcp: { value: 2000, score: 0.6 },
        si: { value: 5000, score: 0.5 }
      }
    })
    const after = {
      ...current,
      metrics: { ...previous.metrics!, lcp: { value: 2500, score: 0.9 } }
    }
    const comparison = compareLighthouseRuns(after, previous)
    expect(comparison?.previousRunId).toBe('before')
    expect(comparison?.scores.performance?.delta).toBeCloseTo(0.3)
    expect(comparison?.scores.seo).toEqual({ before: 0.9, after: null, delta: null })
    expect(comparison?.metrics.lcp).toEqual({ before: 4000, after: 2500, delta: -1500 })
    expect(comparison?.metrics.inp).toBeUndefined()
    expect(compareLighthouseRuns(current, null)).toBeNull()
  })
})
