// Plain-English insights from a Lighthouse result, ranked by what to fix first.
import type {
  LighthouseInsight,
  LighthouseInsightKind,
  LighthouseOverview
} from './lighthouse-overview-types'
import type { LighthouseRunRecord } from './lighthouse-types'
import {
  issueAudits,
  nodeName,
  plural,
  savingsOf,
  type InsightDraft
} from './lighthouse-insight-drafts'
import { loadingInsightDrafts } from './lighthouse-performance-insights'
import { lighthouseAuditStatus, lighthouseAuditSummaries } from './lighthouse-report-audits'
import {
  compareLighthouseRuns,
  lighthouseLcpBreakdown,
  lighthouseThirdParty
} from './lighthouse-report-metrics'
import { lhrTableItems, type LhrAudit, type LighthouseReportJson } from './lighthouse-report-json'
import { lighthouseItemShortUrl } from './lighthouse-report-values'
import { runtimeInsightDrafts } from './lighthouse-runtime-insights'

const GENERIC_OPPORTUNITY_CAP = 6
const CATEGORY_INSIGHT_CAP = 5
const SEVERITY_RANK: Record<LighthouseInsight['severity'], number> = { high: 0, medium: 1, low: 2 }

export function insightSeverityFromSavings(
  savingsMs: number | undefined,
  savingsBytes: number | undefined
): LighthouseInsight['severity'] {
  const ms = savingsMs ?? 0
  const bytes = savingsBytes ?? 0
  if (ms >= 1000 || bytes >= 500 * 1024) {
    return 'high'
  }
  return ms >= 300 || bytes >= 100 * 1024 ? 'medium' : 'low'
}

/** Most severe first; within a severity, the largest time saving, then the largest byte saving. */
export function rankLighthouseInsights(drafts: InsightDraft[]): LighthouseInsight[] {
  return drafts
    .map((draft) => ({
      ...draft,
      severity: draft.severity ?? insightSeverityFromSavings(draft.savingsMs, draft.savingsBytes)
    }))
    .sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        (b.savingsMs ?? 0) - (a.savingsMs ?? 0) ||
        (b.savingsBytes ?? 0) - (a.savingsBytes ?? 0)
    )
}

function firstSentence(markdown: string | undefined): string {
  const plain = (markdown ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`/g, '')
  const match = /^.*?[.!?](\s|$)/.exec(plain.trim())
  return (match ? match[0] : plain).trim()
}

/** Remaining performance audits with an estimated saving, under their own Lighthouse title. */
function genericOpportunities(report: LighthouseReportJson, used: Set<string>): InsightDraft[] {
  const refs = report.categories.performance?.auditRefs ?? []
  const audits = issueAudits(
    report,
    refs.filter((ref) => ref.group !== 'metrics' && ref.group !== 'hidden').map((ref) => ref.id)
  ).filter((audit) => !used.has(audit.id))
  return audits
    .map((audit) => ({ audit, savings: savingsOf([audit]) }))
    .filter(({ savings }) => savings.savingsMs || savings.savingsBytes)
    .sort((a, b) => (b.savings.savingsMs ?? 0) - (a.savings.savingsMs ?? 0))
    .slice(0, GENERIC_OPPORTUNITY_CAP)
    .map(({ audit, savings }) => {
      const url = lhrTableItems(audit.details).map(lighthouseItemShortUrl).find(Boolean)
      const parts = [audit.displayValue, url ? `Biggest: ${url}` : '']
      const detail = parts.filter(Boolean).join('. ')
      return {
        id: audit.id,
        kind: 'opportunity' as const,
        title: audit.title,
        detail: detail ? `${detail}.` : firstSentence(audit.description),
        auditIds: [audit.id],
        ...savings
      }
    })
}

function categoryIssue(audit: LhrAudit, weight: number, kind: LighthouseInsightKind): InsightDraft {
  const items = lhrTableItems(audit.details)
  const example = nodeName(items[0])
  const affected =
    items.length > 0
      ? `${plural(items.length, 'element')} affected${example ? `, e.g. ${example}` : ''}.`
      : ''
  return {
    id: audit.id,
    kind,
    severity: weight >= 7 ? 'high' : weight >= 3 ? 'medium' : 'low',
    title: audit.title,
    detail: [affected, firstSentence(audit.description)].filter(Boolean).join(' '),
    auditIds: [audit.id]
  }
}

/** The heaviest failing audits in a category, e.g. accessibility or SEO. */
function categoryInsights(
  report: LighthouseReportJson,
  categoryId: 'accessibility' | 'seo',
  kind: LighthouseInsightKind
): InsightDraft[] {
  return (report.categories[categoryId]?.auditRefs ?? [])
    .filter((ref) => ref.weight > 0)
    .flatMap((ref) => {
      const audit = report.audits[ref.id]
      return audit && lighthouseAuditStatus(audit) === 'failed'
        ? [{ audit, weight: ref.weight }]
        : []
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, CATEGORY_INSIGHT_CAP)
    .map(({ audit, weight }) => categoryIssue(audit, weight, kind))
}

export function buildLighthouseInsights(report: LighthouseReportJson): LighthouseInsight[] {
  if (report.runtimeError) {
    return []
  }
  const specific = [...loadingInsightDrafts(report), ...runtimeInsightDrafts(report)]
  const used = new Set(specific.flatMap((draft) => draft.auditIds))
  // Stable sort: at equal severity and savings, performance stays ahead of accessibility and SEO.
  return rankLighthouseInsights([
    ...specific,
    ...genericOpportunities(report, used),
    ...categoryInsights(report, 'accessibility', 'accessibility'),
    ...categoryInsights(report, 'seo', 'seo')
  ])
}

export function buildLighthouseOverview(
  run: LighthouseRunRecord,
  report: LighthouseReportJson,
  previous: LighthouseRunRecord | null
): LighthouseOverview {
  return {
    run,
    lighthouseVersion: report.lighthouseVersion,
    finalUrl: report.finalDisplayedUrl ?? report.finalUrl ?? report.mainDocumentUrl ?? run.url,
    warnings: (report.runWarnings ?? []).filter((warning) => typeof warning === 'string'),
    insights: buildLighthouseInsights(report),
    lcp: lighthouseLcpBreakdown(report),
    thirdParty: lighthouseThirdParty(report),
    comparison: compareLighthouseRuns(run, previous),
    audits: lighthouseAuditSummaries(report)
  }
}
