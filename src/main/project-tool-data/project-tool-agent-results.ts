// Compact JSON views of sends, runs and audits for agents; full reports stay in the app.
import type { RequestSendResult } from '../../shared/requests-types'
import type {
  LighthouseMetricId,
  LighthouseMetrics,
  LighthouseRunRecord,
  LighthouseScores
} from '../../shared/lighthouse-types'
import type {
  LighthouseAuditDetail,
  LighthouseInsight,
  LighthouseOverview
} from '../../shared/lighthouse-overview-types'

export const BODY_PREVIEW_CHARS = 2_048
export const TOP_INSIGHTS = 5
export const AUDIT_ITEM_CAP = 15

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function percent(score: number | null | undefined): number | null {
  return typeof score === 'number' ? Math.round(score * 100) : null
}

function iso(time: number | undefined): string | undefined {
  return typeof time === 'number' ? new Date(time).toISOString() : undefined
}

export function compactSendResult(result: RequestSendResult): Record<string, unknown> {
  const contentType = result.headers.find((row) => row.name.toLowerCase() === 'content-type')
  const preview = result.body.text.slice(0, BODY_PREVIEW_CHARS)
  return {
    status: result.status,
    status_text: result.statusText,
    time_ms: Math.round(result.durationMs),
    size_bytes: result.sizeBytes,
    ...(contentType ? { content_type: contentType.value } : {}),
    body: preview,
    ...(result.body.image
      ? { image: `${result.body.image.mimeType}, shown in the Requests tab` }
      : {}),
    ...(result.body.truncated || preview.length < result.body.text.length
      ? { body_truncated: true }
      : {}),
    ...(result.error ? { error: result.error } : {})
  }
}

export function compactScores(scores: LighthouseScores): Record<string, number | null> {
  return Object.fromEntries(
    Object.entries(scores).map(([category, score]) => [category, percent(score)])
  )
}

const TIMED_METRICS: readonly Exclude<LighthouseMetricId, 'cls'>[] = [
  'lcp',
  'fcp',
  'tbt',
  'inp',
  'si'
]

export function compactVitals(metrics: LighthouseMetrics | null): Record<string, unknown> | null {
  if (!metrics) {
    return null
  }
  const vitals: Record<string, unknown> = {}
  for (const id of TIMED_METRICS) {
    const metric = metrics[id]
    if (metric) {
      vitals[id] = { ms: Math.round(metric.value), score: percent(metric.score) }
    }
  }
  vitals.cls = {
    value: Math.round(metrics.cls.value * 1000) / 1000,
    score: percent(metrics.cls.score)
  }
  return vitals
}

const SEVERITY_RANK = { high: 0, medium: 1, low: 2 } as const

export function topInsights(
  insights: readonly LighthouseInsight[],
  count = TOP_INSIGHTS
): Record<string, unknown>[] {
  // Stable sort keeps the overview's own ranking within each severity.
  return [...insights]
    .sort((left, right) => SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity])
    .slice(0, count)
    .map((insight) => ({
      id: insight.id,
      severity: insight.severity,
      title: insight.title,
      detail: clip(insight.detail, 300),
      audits: insight.auditIds.slice(0, 5),
      ...(insight.savingsMs ? { savings_ms: Math.round(insight.savingsMs) } : {}),
      ...(insight.savingsBytes ? { savings_kb: Math.round(insight.savingsBytes / 1024) } : {})
    }))
}

export function compactRunRow(run: LighthouseRunRecord): Record<string, unknown> {
  return {
    run_id: run.id,
    url: run.url,
    ...(run.name ? { name: run.name } : {}),
    device: run.device,
    status: run.status,
    started_at: iso(run.startedAt),
    ...(run.status === 'done' ? { scores: compactScores(run.scores) } : {}),
    ...(run.error ? { error: clip(run.error, 300) } : {})
  }
}

export function compactLighthouseRun(
  run: LighthouseRunRecord,
  overview: LighthouseOverview | null
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    run_id: run.id,
    url: run.url,
    device: run.device,
    status: run.status,
    finished_at: iso(run.finishedAt)
  }
  if (run.status !== 'done') {
    return run.error ? { ...base, error: clip(run.error, 500) } : base
  }
  const comparison = overview?.comparison
  return {
    ...base,
    scores: compactScores(run.scores),
    vitals: compactVitals(run.metrics),
    ...(run.browser === 'electron'
      ? {
          browser_note:
            "Ran in Muster's fallback browser (no Chrome found); scores are less reliable."
        }
      : {}),
    insights: overview ? topInsights(overview.insights) : [],
    ...(overview?.lcp?.element
      ? { lcp_element: overview.lcp.element.selector ?? overview.lcp.element.nodeLabel ?? null }
      : {}),
    ...(comparison
      ? {
          since_previous: {
            run_id: comparison.previousRunId,
            scores: Object.fromEntries(
              Object.entries(comparison.scores).map(([id, delta]) => [id, percent(delta?.delta)])
            )
          }
        }
      : {}),
    ...(overview && overview.warnings.length > 0
      ? { warnings: overview.warnings.slice(0, 3).map((warning) => clip(warning, 200)) }
      : {})
  }
}

export function compactAuditDetail(
  detail: LighthouseAuditDetail,
  cap = AUDIT_ITEM_CAP
): Record<string, unknown> {
  const items = detail.items.slice(0, cap).map((item) => ({
    ...Object.fromEntries(
      Object.entries(item.cells).map(([key, value]) => [
        key,
        typeof value === 'string' ? clip(value, 200) : value
      ])
    ),
    ...(item.selector ? { selector: item.selector } : {}),
    ...(item.snippet ? { snippet: clip(item.snippet, 200) } : {}),
    ...(item.url && !Object.values(item.cells).includes(item.url) ? { url: item.url } : {})
  }))
  return {
    id: detail.id,
    title: detail.title,
    status: detail.status,
    score: percent(detail.score),
    ...(detail.displayValue ? { display_value: detail.displayValue } : {}),
    description: clip(detail.description, 600),
    ...(detail.savingsMs ? { savings_ms: Math.round(detail.savingsMs) } : {}),
    ...(detail.savingsBytes ? { savings_kb: Math.round(detail.savingsBytes / 1024) } : {}),
    columns: detail.columns.map((column) => ({ key: column.key, label: column.label })),
    items,
    omitted_items: detail.omittedItems + Math.max(0, detail.items.length - cap),
    ...(detail.errorMessage ? { error: clip(detail.errorMessage, 300) } : {}),
    ...(detail.warnings?.length ? { warnings: detail.warnings.slice(0, 3) } : {})
  }
}
