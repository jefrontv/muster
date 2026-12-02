import { describe, expect, it } from 'vitest'
import type { LighthouseAuditDetail } from '../../shared/lighthouse-overview-types'
import {
  BODY_PREVIEW_CHARS,
  compactAuditDetail,
  compactLighthouseRun,
  compactSendResult
} from './project-tool-agent-results'
import { overviewFor, runRecord, METRICS } from './project-tool-agent-test-fixtures'

describe('compactSendResult', () => {
  it('previews the first 2 KB of the body and flags the cut', () => {
    const result = compactSendResult({
      status: 200,
      statusText: 'OK',
      durationMs: 10,
      sizeBytes: 5000,
      headers: [],
      body: { text: 'x'.repeat(5000), truncated: false }
    })
    expect((result.body as string).length).toBe(BODY_PREVIEW_CHARS)
    expect(result.body_truncated).toBe(true)
    expect(result).not.toHaveProperty('content_type')
  })

  it('passes a network error through', () => {
    expect(
      compactSendResult({
        status: 0,
        statusText: '',
        durationMs: 3,
        sizeBytes: 0,
        headers: [],
        body: { text: '', truncated: false },
        error: 'ECONNREFUSED'
      })
    ).toMatchObject({ status: 0, error: 'ECONNREFUSED', body: '' })
  })
})

describe('compactLighthouseRun', () => {
  it('reports a failed run with its error and no scores', () => {
    expect(compactLighthouseRun(runRecord({ status: 'failed', error: 'Timed out' }), null)).toEqual(
      {
        run_id: 'run-1',
        url: 'https://example.com/',
        device: 'mobile',
        status: 'failed',
        finished_at: undefined,
        error: 'Timed out'
      }
    )
  })

  it('adds the comparison, warnings and the fallback-browser note', () => {
    const run = runRecord({
      status: 'done',
      browser: 'electron',
      scores: { performance: 0.5 },
      metrics: { ...METRICS, inp: { value: 180.2, score: 0.9 } }
    })
    const overview = {
      ...overviewFor(run),
      warnings: ['The page redirected.'],
      comparison: {
        previousRunId: 'run-0',
        previousFinishedAt: 1,
        scores: { performance: { before: 0.6, after: 0.5, delta: -0.1 } },
        metrics: {}
      }
    }
    const result = compactLighthouseRun(run, overview)
    expect(result.since_previous).toEqual({ run_id: 'run-0', scores: { performance: -10 } })
    expect(result.warnings).toEqual(['The page redirected.'])
    expect(result.browser_note).toMatch(/less reliable/)
    expect(result.vitals).toMatchObject({ inp: { ms: 180, score: 90 } })
  })
})

it('caps audit items and counts what was left out', () => {
  const detail: LighthouseAuditDetail = {
    id: 'render-blocking-resources',
    title: 'Eliminate render-blocking resources',
    description: 'Resources are blocking the first paint.',
    score: 0.42,
    status: 'failed',
    categoryIds: ['performance'],
    weight: 0,
    savingsMs: 310.2,
    columns: [{ key: 'url', label: 'URL', valueType: 'url' }],
    items: Array.from({ length: 20 }, (_, index) => ({
      cells: { url: `https://x.test/${index}.css` },
      url: `https://x.test/${index}.css`
    })),
    omittedItems: 4
  }
  const result = compactAuditDetail(detail, 3)
  expect(result.items).toEqual([
    { url: 'https://x.test/0.css' },
    { url: 'https://x.test/1.css' },
    { url: 'https://x.test/2.css' }
  ])
  expect(result).toMatchObject({ score: 42, savings_ms: 310, omitted_items: 21 })
})
