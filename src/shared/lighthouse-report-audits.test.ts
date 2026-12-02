import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  LIGHTHOUSE_AUDIT_ITEM_CAP,
  lighthouseAuditDetail,
  lighthouseAuditSavingsBytes,
  lighthouseAuditSavingsMs,
  lighthouseAuditStatus,
  lighthouseAuditSummaries
} from './lighthouse-report-audits'
import {
  parseLighthouseReport,
  type LhrAudit,
  type LighthouseReportJson
} from './lighthouse-report-json'
import { lighthouseCellText, lighthouseShortUrl } from './lighthouse-report-values'

const bbc = parseLighthouseReport(
  readFileSync(join(__dirname, '__fixtures__', 'lighthouse-bbc-mobile.json'), 'utf8')
) as LighthouseReportJson

function audit(overrides: Partial<LhrAudit>): LhrAudit {
  return { id: 'a', title: 'A', score: 0, scoreDisplayMode: 'binary', ...overrides }
}

describe('lighthouseAuditStatus', () => {
  it('maps display modes and score bands', () => {
    expect(lighthouseAuditStatus(audit({ scoreDisplayMode: 'notApplicable' }))).toBe(
      'not-applicable'
    )
    expect(lighthouseAuditStatus(audit({ scoreDisplayMode: 'error', score: null }))).toBe('error')
    expect(lighthouseAuditStatus(audit({ scoreDisplayMode: 'manual' }))).toBe('manual')
    expect(lighthouseAuditStatus(audit({ score: 1 }))).toBe('passed')
    expect(lighthouseAuditStatus(audit({ scoreDisplayMode: 'metricSavings', score: 0.5 }))).toBe(
      'warning'
    )
    expect(lighthouseAuditStatus(audit({ scoreDisplayMode: 'numeric', score: 0.2 }))).toBe('failed')
  })
})

describe('savings', () => {
  it('takes the largest non-CLS metric saving, else the overall estimate', () => {
    expect(
      lighthouseAuditSavingsMs(audit({ metricSavings: { FCP: 150, LCP: 900, CLS: 0.2 } }))
    ).toBe(900)
    expect(
      lighthouseAuditSavingsMs(audit({ details: { type: 'opportunity', overallSavingsMs: 310.4 } }))
    ).toBe(310)
    expect(
      lighthouseAuditSavingsMs(audit({ score: 1, metricSavings: { LCP: 900 } }))
    ).toBeUndefined()
  })

  it('reads byte savings from the overall figure, debug data or item sums', () => {
    expect(lighthouseAuditSavingsBytes(bbc.audits['image-delivery-insight'])).toBe(604669)
    expect(
      lighthouseAuditSavingsBytes(
        audit({ details: { type: 'table', items: [{ wastedBytes: 100 }, { wastedBytes: 50 }] } })
      )
    ).toBe(150)
  })
})

describe('lighthouseAuditSummaries', () => {
  const summaries = lighthouseAuditSummaries(bbc)
  const byId = new Map(summaries.map((summary) => [summary.id, summary]))

  it('lists visible audits of the four categories and leaves hidden ones out', () => {
    expect(byId.has('network-requests')).toBe(false)
    expect(byId.has('agent-accessibility-tree')).toBe(false)
    expect(byId.get('largest-contentful-paint')).toMatchObject({
      categoryIds: ['performance'],
      groupId: 'metrics',
      weight: 25,
      metricIds: ['lcp'],
      status: 'failed'
    })
    expect(byId.get('unused-javascript')).toMatchObject({ savingsMs: 1360, savingsBytes: 961710 })
    expect(byId.get('button-name')?.categoryIds).toEqual(['accessibility'])
  })
})

describe('lighthouseAuditDetail', () => {
  it('formats table cells and adds sub-item rows', () => {
    const detail = lighthouseAuditDetail(bbc, 'image-delivery-insight')
    expect(detail?.columns.map((column) => column.key)).toEqual([
      'node',
      'url',
      'totalBytes',
      'wastedBytes'
    ])
    expect(detail?.items[0].cells.wastedBytes).toBe('339 KiB')
    expect(detail?.items[0].url).toBe('https://ichef.bbc.co.uk/images/ic/raw/p0pqn3c5.jpg.webp')
    expect(detail?.items[1].subItem).toBe(true)
    expect(detail?.items[1].cells.url).toMatch(/larger than it needs to be/)
  })

  it('flattens list details into checks and nodes', () => {
    const detail = lighthouseAuditDetail(bbc, 'lcp-discovery-insight')
    expect(detail?.items[0].cells).toEqual({
      label: 'fetchpriority=high should be applied',
      result: 'Fail'
    })
    expect(detail?.items.at(-1)?.nodeLabel).toBe('Warren Buffett')
  })

  it('caps long tables and counts what it left out', () => {
    const items = Array.from({ length: LIGHTHOUSE_AUDIT_ITEM_CAP + 7 }, (_, i) => ({
      url: `https://example.com/${i}.js`
    }))
    const report: LighthouseReportJson = {
      lighthouseVersion: '13.0.0',
      categories: {},
      audits: {
        big: audit({
          id: 'big',
          details: { type: 'table', headings: [{ key: 'url', valueType: 'url' }], items }
        })
      }
    }
    const detail = lighthouseAuditDetail(report, 'big')
    expect(detail?.items).toHaveLength(LIGHTHOUSE_AUDIT_ITEM_CAP)
    expect(detail?.omittedItems).toBe(7)
    expect(lighthouseAuditDetail(report, 'missing')).toBeNull()
  })
})

describe('cell and URL text', () => {
  it('formats by value type', () => {
    expect(lighthouseCellText(2048, 'bytes')).toBe('2 KiB')
    expect(lighthouseCellText(1460, 'ms')).toBe('1.5 s')
    expect(lighthouseCellText(0.07294, 'numeric', 0.001)).toBe('0.073')
    expect(
      lighthouseCellText(
        { type: 'source-location', url: 'https://a.com/x.js', line: 9 },
        'source-location'
      )
    ).toBe('https://a.com/x.js:10')
    expect(lighthouseCellText({ type: 'link', text: 'Docs', url: 'https://a.com' }, 'link')).toBe(
      'Docs'
    )
    expect(lighthouseCellText(undefined, 'text')).toBeNull()
  })

  it('shortens http URLs and rejects inline code', () => {
    expect(lighthouseShortUrl('https://cdn.example.com/a/b/app.js?v=1')).toBe(
      'cdn.example.com/…/app.js'
    )
    expect(lighthouseShortUrl('https://example.com/')).toBe('example.com')
    expect(lighthouseShortUrl('.btn { color: red }')).toBeNull()
  })
})
