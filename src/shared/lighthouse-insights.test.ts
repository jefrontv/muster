import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildLighthouseInsights,
  buildLighthouseOverview,
  insightSeverityFromSavings,
  rankLighthouseInsights
} from './lighthouse-insights'
import { parseLighthouseReport, type LighthouseReportJson } from './lighthouse-report-json'
import type { LighthouseRunRecord } from './lighthouse-types'

// A real Lighthouse 13.6 mobile run against bbc.com, trimmed to 12 items per table.
const bbc = parseLighthouseReport(
  readFileSync(join(__dirname, '__fixtures__', 'lighthouse-bbc-mobile.json'), 'utf8')
) as LighthouseReportJson

function run(overrides: Partial<LighthouseRunRecord> = {}): LighthouseRunRecord {
  return {
    id: 'run-2',
    projectId: 'repo:abc',
    url: 'https://www.bbc.com/',
    device: 'mobile',
    categories: ['performance', 'accessibility', 'best-practices', 'seo'],
    status: 'done',
    startedAt: 2000,
    finishedAt: 3000,
    browser: 'chrome',
    scores: { performance: 0.33 },
    metrics: null,
    reportFile: 'run-2.json',
    ...overrides
  }
}

describe('buildLighthouseInsights on a real report', () => {
  const insights = buildLighthouseInsights(bbc)
  const byId = new Map(insights.map((insight) => [insight.id, insight]))

  it('names the LCP element and the discovery fixes', () => {
    const lcp = byId.get('lcp')
    expect(lcp?.severity).toBe('high')
    expect(lcp?.title).toBe('Largest paint takes 9.6 s')
    expect(lcp?.detail).toContain('“Warren Buffett”')
    expect(lcp?.detail).toContain('resource load delay')
    expect(lcp?.detail).toContain('loading=lazy')
    expect(lcp?.auditIds).toEqual([
      'largest-contentful-paint',
      'lcp-breakdown-insight',
      'lcp-discovery-insight'
    ])
  })

  it('sums image savings and sorts the reasons', () => {
    const images = byId.get('images-delivery')
    expect(images?.title).toBe('Images could be 590 KiB smaller')
    expect(images?.savingsBytes).toBe(604669)
    expect(images?.detail).toMatch(/larger than shown/)
    expect(images?.detail).toContain('ichef.bbc.co.uk/…/p0pqn3c5.jpg.webp')
  })

  it('covers unused JavaScript, main-thread work and third parties', () => {
    expect(byId.get('unused-javascript')?.title).toBe('939 KiB of JavaScript is never used')
    expect(byId.get('unused-javascript')?.savingsMs).toBe(1360)
    expect(byId.get('main-thread')?.detail).toContain('Long tasks block input for 3.6 s')
    const thirdParty = byId.get('third-party')
    expect(thirdParty?.detail).toMatch(/^Biggest: bbci\.co\.uk/)
    expect(thirdParty?.auditIds).toEqual(['third-parties-insight'])
  })

  it('falls back to the audit title for other savings, skipping passed metrics', () => {
    expect(byId.get('cache-insight')?.title).toBe('Use efficient cache lifetimes')
    expect(byId.has('layout-shift')).toBe(false)
    expect(byId.has('render-blocking')).toBe(false)
  })

  it('lists failing accessibility audits by weight', () => {
    expect(byId.get('button-name')?.kind).toBe('accessibility')
    expect(byId.get('button-name')?.severity).toBe('high')
    expect(byId.get('heading-order')?.detail).toMatch(/^2 elements affected/)
  })

  it('ranks by severity, then time saved, then bytes saved', () => {
    const order = { high: 0, medium: 1, low: 2 }
    for (let i = 1; i < insights.length; i++) {
      expect(order[insights[i - 1].severity]).toBeLessThanOrEqual(order[insights[i].severity])
    }
    expect(insights[0].id).toBe('main-thread')
    expect(insights[1].id).toBe('unused-javascript')
  })

  it('keeps each insight short plain text with its source audits', () => {
    for (const insight of insights) {
      expect(insight.title.length).toBeLessThan(90)
      expect(insight.detail.length).toBeLessThan(400)
      expect(insight.auditIds.every((id) => id in bbc.audits)).toBe(true)
    }
  })

  it('returns nothing for a run Lighthouse could not load', () => {
    expect(
      buildLighthouseInsights({ ...bbc, runtimeError: { code: 'PAGE_HUNG', message: 'x' } })
    ).toEqual([])
  })
})

describe('older Lighthouse audit ids', () => {
  const legacy: LighthouseReportJson = {
    lighthouseVersion: '11.7.0',
    categories: {},
    audits: {
      'render-blocking-resources': {
        id: 'render-blocking-resources',
        title: 'Eliminate render-blocking resources',
        score: 0,
        scoreDisplayMode: 'metricSavings',
        details: {
          type: 'opportunity',
          overallSavingsMs: 820,
          items: [{ url: 'https://example.com/a.css' }, { url: 'https://example.com/b/c.js' }]
        }
      },
      'cumulative-layout-shift': {
        id: 'cumulative-layout-shift',
        title: 'CLS',
        score: 0.3,
        scoreDisplayMode: 'numeric',
        numericValue: 0.31
      },
      'layout-shift-elements': {
        id: 'layout-shift-elements',
        title: 'Avoid large layout shifts',
        score: null,
        scoreDisplayMode: 'informative',
        details: {
          type: 'table',
          items: [{ node: { type: 'node', nodeLabel: 'Hero banner' }, score: 0.25 }]
        }
      },
      'server-response-time': {
        id: 'server-response-time',
        title: 'Reduce initial server response time',
        score: 0,
        scoreDisplayMode: 'metricSavings',
        numericValue: 1460,
        displayValue: 'Root document took 1,460 ms',
        details: { type: 'opportunity', overallSavingsMs: 1350 }
      }
    }
  }
  const byId = new Map(buildLighthouseInsights(legacy).map((insight) => [insight.id, insight]))

  it('reads render blocking, layout shifts and server time from the old ids', () => {
    expect(byId.get('render-blocking')?.title).toBe('2 files block the first paint')
    expect(byId.get('render-blocking')?.savingsMs).toBe(820)
    expect(byId.get('render-blocking')?.detail).toContain('example.com/a.css, example.com/…/c.js')
    expect(byId.get('layout-shift')?.title).toBe('Content shifts while loading (CLS 0.31)')
    expect(byId.get('layout-shift')?.severity).toBe('high')
    expect(byId.get('layout-shift')?.detail).toContain('“Hero banner”')
    expect(byId.get('server')?.title).toBe('The server takes 1.5 s to respond')
  })
})

describe('ranking', () => {
  it('derives severity from savings when none is set', () => {
    expect(insightSeverityFromSavings(1200, undefined)).toBe('high')
    expect(insightSeverityFromSavings(undefined, 200 * 1024)).toBe('medium')
    expect(insightSeverityFromSavings(50, 1000)).toBe('low')
    const ranked = rankLighthouseInsights([
      { id: 'a', kind: 'opportunity', title: 'a', detail: '', auditIds: [], savingsMs: 100 },
      { id: 'b', kind: 'opportunity', title: 'b', detail: '', auditIds: [], savingsMs: 2000 },
      { id: 'c', kind: 'seo', severity: 'high', title: 'c', detail: '', auditIds: [] }
    ])
    expect(ranked.map((insight) => insight.id)).toEqual(['b', 'c', 'a'])
  })
})

describe('buildLighthouseOverview', () => {
  it('assembles a compact overview with the comparison', () => {
    const previous = run({
      id: 'run-1',
      startedAt: 0,
      finishedAt: 1000,
      scores: { performance: 0.5 }
    })
    const overview = buildLighthouseOverview(run(), bbc, previous)
    expect(overview.lighthouseVersion).toBe('13.6.0')
    expect(overview.finalUrl).toBe('https://www.bbc.com/')
    expect(overview.comparison?.scores.performance?.delta).toBeCloseTo(-0.17)
    expect(overview.lcp?.phases.map((phase) => phase.id)).toEqual([
      'ttfb',
      'load-delay',
      'load-time',
      'render-delay'
    ])
    expect(overview.thirdParty[0]).toMatchObject({ entity: 'bbci.co.uk', mainThreadMs: 727 })
    expect(JSON.stringify(overview).length).toBeLessThan(120_000)
  })
})
