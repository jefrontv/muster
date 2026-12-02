// Scores, Core Web Vitals, LCP phases, third parties and run-to-run deltas from a Lighthouse result.
import type {
  LighthouseComparison,
  LighthouseDelta,
  LighthouseLcpBreakdown,
  LighthouseLcpPhaseId,
  LighthouseThirdPartyEntry
} from './lighthouse-overview-types'
import type {
  LighthouseCategory,
  LighthouseMetric,
  LighthouseMetricId,
  LighthouseMetrics,
  LighthouseRunRecord,
  LighthouseScores
} from './lighthouse-types'
import { LIGHTHOUSE_METRIC_AUDIT_IDS } from './lighthouse-report-audits'
import {
  lhrFirstNode,
  lhrNumber,
  lhrRecords,
  lhrTableItems,
  type LighthouseReportJson
} from './lighthouse-report-json'
import { lighthouseCellText } from './lighthouse-report-values'

export function lighthouseScoresFromReport(
  report: LighthouseReportJson,
  categories: readonly LighthouseCategory[]
): LighthouseScores {
  const scores: LighthouseScores = {}
  for (const category of categories) {
    scores[category] = lhrNumber(report.categories[category]?.score) ?? null
  }
  return scores
}

function metric(report: LighthouseReportJson, id: LighthouseMetricId): LighthouseMetric | null {
  const audit = report.audits[LIGHTHOUSE_METRIC_AUDIT_IDS[id]]
  const value = lhrNumber(audit?.numericValue)
  if (!audit || value === undefined) {
    return null
  }
  return { value, score: lhrNumber(audit.score) ?? null }
}

/** Null when the performance category did not run. */
export function lighthouseMetricsFromReport(
  report: LighthouseReportJson
): LighthouseMetrics | null {
  const lcp = metric(report, 'lcp')
  const cls = metric(report, 'cls')
  const tbt = metric(report, 'tbt')
  const fcp = metric(report, 'fcp')
  const si = metric(report, 'si')
  if (!lcp || !cls || !tbt || !fcp || !si) {
    return null
  }
  const inp = metric(report, 'inp')
  return { lcp, cls, tbt, fcp, si, ...(inp ? { inp } : {}) }
}

const LCP_PHASES: Record<string, { id: LighthouseLcpPhaseId; label: string }> = {
  timeToFirstByte: { id: 'ttfb', label: 'Time to first byte' },
  TTFB: { id: 'ttfb', label: 'Time to first byte' },
  resourceLoadDelay: { id: 'load-delay', label: 'Resource load delay' },
  'Load Delay': { id: 'load-delay', label: 'Resource load delay' },
  resourceLoadDuration: { id: 'load-time', label: 'Resource load duration' },
  'Load Time': { id: 'load-time', label: 'Resource load duration' },
  elementRenderDelay: { id: 'render-delay', label: 'Element render delay' },
  'Render Delay': { id: 'render-delay', label: 'Element render delay' }
}

// Lighthouse 12+ uses lcp-breakdown-insight; 10 and 11 put the phases in largest-contentful-paint-element.
const LCP_AUDIT_IDS = ['lcp-breakdown-insight', 'largest-contentful-paint-element']

export function lighthouseLcpBreakdown(
  report: LighthouseReportJson
): LighthouseLcpBreakdown | null {
  for (const auditId of LCP_AUDIT_IDS) {
    const details = report.audits[auditId]?.details
    if (!details) {
      continue
    }
    const phases: LighthouseLcpBreakdown['phases'] = []
    for (const item of lhrTableItems(details)) {
      const key = typeof item.subpart === 'string' ? item.subpart : item.phase
      const phase = typeof key === 'string' ? LCP_PHASES[key] : undefined
      const ms = lhrNumber(item.duration) ?? lhrNumber(item.timing)
      if (phase && ms !== undefined && !phases.some((existing) => existing.id === phase.id)) {
        const label = typeof item.label === 'string' ? item.label : phase.label
        phases.push({ id: phase.id, label, ms: Math.round(ms) })
      }
    }
    const node = lhrFirstNode(details)
    if (phases.length === 0 && !node) {
      continue
    }
    const element = node
      ? {
          ...(node.selector ? { selector: node.selector } : {}),
          ...(node.snippet ? { snippet: node.snippet } : {}),
          ...(node.nodeLabel ? { nodeLabel: node.nodeLabel } : {})
        }
      : null
    return { element, phases }
  }
  return null
}

const THIRD_PARTY_AUDIT_IDS = ['third-parties-insight', 'third-party-summary']

/** Third parties by main-thread cost, first-party entities left out. */
export function lighthouseThirdParty(report: LighthouseReportJson): LighthouseThirdPartyEntry[] {
  const firstParty = new Set(
    (report.entities ?? []).filter((entity) => entity.isFirstParty).map((entity) => entity.name)
  )
  for (const auditId of THIRD_PARTY_AUDIT_IDS) {
    const audit = report.audits[auditId]
    if (!audit?.details) {
      continue
    }
    return lhrRecords(audit.details.items)
      .map((item) => ({
        entity: lighthouseCellText(item.entity, 'text') ?? '',
        transferBytes: Math.round(lhrNumber(item.transferSize) ?? 0),
        blockingMs: Math.round(lhrNumber(item.blockingTime) ?? 0),
        mainThreadMs: Math.round(lhrNumber(item.mainThreadTime) ?? 0)
      }))
      .filter((entry) => entry.entity && !firstParty.has(entry.entity))
      .sort((a, b) => b.mainThreadMs - a.mainThreadMs || b.transferBytes - a.transferBytes)
  }
  return []
}

function comparableUrl(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.hash = ''
    return parsed.href.replace(/\/$/, '')
  } catch {
    return url.trim()
  }
}

/** The latest finished run of the same URL and device that ended before this one started. */
export function findPreviousLighthouseRun(
  runs: readonly LighthouseRunRecord[],
  current: LighthouseRunRecord
): LighthouseRunRecord | null {
  const url = comparableUrl(current.url)
  let best: LighthouseRunRecord | null = null
  for (const run of runs) {
    if (
      run.id === current.id ||
      run.status !== 'done' ||
      run.device !== current.device ||
      run.finishedAt === undefined ||
      run.finishedAt > current.startedAt ||
      comparableUrl(run.url) !== url
    ) {
      continue
    }
    if (!best || run.finishedAt > (best.finishedAt ?? 0)) {
      best = run
    }
  }
  return best
}

function delta(
  before: number | null | undefined,
  after: number | null | undefined
): LighthouseDelta {
  const b = before ?? null
  const a = after ?? null
  return { before: b, after: a, delta: a !== null && b !== null ? a - b : null }
}

const METRIC_IDS: LighthouseMetricId[] = ['lcp', 'cls', 'tbt', 'inp', 'fcp', 'si']

export function compareLighthouseRuns(
  current: LighthouseRunRecord,
  previous: LighthouseRunRecord | null
): LighthouseComparison | null {
  if (!previous || previous.finishedAt === undefined) {
    return null
  }
  const scores: LighthouseComparison['scores'] = {}
  for (const category of new Set([...current.categories, ...previous.categories])) {
    if (current.scores[category] !== undefined || previous.scores[category] !== undefined) {
      scores[category] = delta(previous.scores[category], current.scores[category])
    }
  }
  const metrics: LighthouseComparison['metrics'] = {}
  for (const id of METRIC_IDS) {
    const before = previous.metrics?.[id]?.value
    const after = current.metrics?.[id]?.value
    if (before !== undefined || after !== undefined) {
      metrics[id] = delta(before, after)
    }
  }
  return {
    previousRunId: previous.id,
    previousFinishedAt: previous.finishedAt,
    scores,
    metrics
  }
}
