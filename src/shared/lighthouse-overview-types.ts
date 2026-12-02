// Compact, renderer-ready views of a Lighthouse report; the full JSON stays in the main process.
import type {
  LighthouseCategory,
  LighthouseMetricId,
  LighthouseRunRecord
} from './lighthouse-types'

export type LighthouseAuditStatus =
  | 'failed'
  | 'warning'
  | 'passed'
  | 'informative'
  | 'manual'
  | 'not-applicable'
  | 'error'

export type LighthouseAuditSummary = {
  id: string
  title: string
  /** Lighthouse's markdown description, links included. */
  description: string
  score: number | null
  status: LighthouseAuditStatus
  displayValue?: string
  categoryIds: LighthouseCategory[]
  /** Lighthouse's audit group within the category, e.g. 'a11y-names-labels'. */
  groupId?: string
  /** Weight in the category score; 0 for diagnostics. */
  weight: number
  savingsMs?: number
  savingsBytes?: number
  /** Metric ids this audit affects, for linking audits to vitals. */
  metricIds?: LighthouseMetricId[]
}

export type LighthouseAuditColumn = {
  key: string
  label: string
  valueType: string
}

export type LighthouseAuditItem = {
  /** Display-ready cell values keyed by column key. */
  cells: Record<string, string | number | null>
  url?: string
  selector?: string
  snippet?: string
  nodeLabel?: string
  /** A detail row under the item before it, e.g. the reason an image is flagged. */
  subItem?: boolean
}

export type LighthouseAuditDetail = LighthouseAuditSummary & {
  columns: LighthouseAuditColumn[]
  items: LighthouseAuditItem[]
  /** Items left out past the display cap. */
  omittedItems: number
  errorMessage?: string
  warnings?: string[]
}

export type LighthouseInsightKind =
  | 'opportunity'
  | 'lcp'
  | 'render-blocking'
  | 'images'
  | 'third-party'
  | 'javascript'
  | 'server'
  | 'layout-shift'
  | 'accessibility'
  | 'seo'

export type LighthouseInsight = {
  id: string
  kind: LighthouseInsightKind
  severity: 'high' | 'medium' | 'low'
  title: string
  /** One or two plain sentences, markdown allowed. */
  detail: string
  auditIds: string[]
  savingsMs?: number
  savingsBytes?: number
}

export type LighthouseLcpPhaseId = 'ttfb' | 'load-delay' | 'load-time' | 'render-delay'

export type LighthouseLcpBreakdown = {
  element: { selector?: string; snippet?: string; nodeLabel?: string } | null
  phases: { id: LighthouseLcpPhaseId; label: string; ms: number }[]
}

export type LighthouseThirdPartyEntry = {
  entity: string
  transferBytes: number
  blockingMs: number
  mainThreadMs: number
}

export type LighthouseDelta = { before: number | null; after: number | null; delta: number | null }

export type LighthouseComparison = {
  previousRunId: string
  previousFinishedAt: number
  scores: Partial<Record<LighthouseCategory, LighthouseDelta>>
  metrics: Partial<Record<LighthouseMetricId, LighthouseDelta>>
}

export type LighthouseOverview = {
  run: LighthouseRunRecord
  lighthouseVersion: string
  finalUrl: string
  /** Lighthouse run warnings, e.g. a redirect or a slow host. */
  warnings: string[]
  insights: LighthouseInsight[]
  lcp: LighthouseLcpBreakdown | null
  thirdParty: LighthouseThirdPartyEntry[]
  /** Against the previous finished run of the same URL and device. */
  comparison: LighthouseComparison | null
  audits: LighthouseAuditSummary[]
}
