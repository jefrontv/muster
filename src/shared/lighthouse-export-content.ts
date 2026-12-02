// A plain, already-translated view of a Lighthouse overview that the HTML and Markdown exports render.
import type { LighthouseOverview } from './lighthouse-overview-types'
import type {
  LighthouseCategory,
  LighthouseMetricId,
  LighthouseNote,
  LighthouseSummary
} from './lighthouse-types'
import { LIGHTHOUSE_CATEGORIES } from './lighthouse-types'
import {
  formatLighthouseBytes,
  formatLighthouseMetricDelta,
  formatLighthouseMetricValue,
  formatLighthouseMs,
  formatLighthouseScoreDelta,
  lighthouseCategoryLabel,
  lighthouseDeltaDirection,
  lighthouseFallbackTranslate,
  lighthouseMetricLabel,
  lighthouseMetricRating,
  lighthouseMetricRatingLabel,
  lighthouseScoreBand,
  lighthouseScorePercent,
  lighthouseVisibleMetricIds,
  type LighthouseDeltaDirection,
  type LighthouseMetricRating,
  type LighthouseScoreBand,
  type LighthouseTranslate
} from './lighthouse-export-ratings'
import { groupLighthouseNotes, lighthouseAuthorLabel } from './lighthouse-export-notes'

export type LighthouseExportInput = {
  overview: LighthouseOverview
  summary: LighthouseSummary | null
  notes: readonly LighthouseNote[]
  t?: LighthouseTranslate
  /** Defaults to an ISO date and time, so output is stable in tests. */
  formatTime?: (ms: number) => string
}

export type LighthouseExportNote = { author: string; time: string; markdown: string }

export type LighthouseExportContent = {
  title: string
  url: string
  meta: string
  browserWarning: string | null
  summary: LighthouseExportNote | null
  runNotes: LighthouseExportNote[]
  scores: { label: string; percent: number | null; band: LighthouseScoreBand }[]
  vitals: {
    label: string
    value: string
    rating: LighthouseMetricRating
    ratingLabel: string
    notes: LighthouseExportNote[]
  }[]
  insights: {
    title: string
    detail: string
    severity: 'high' | 'medium' | 'low'
    savings: string | null
    notes: { audit: string; notes: LighthouseExportNote[] }[]
  }[]
  comparison: {
    since: string
    rows: {
      label: string
      before: string
      after: string
      delta: string
      direction: LighthouseDeltaDirection
    }[]
  } | null
  /** Audits with notes that no insight already shows. */
  auditNotes: { audit: string; notes: LighthouseExportNote[] }[]
  headings: Record<
    'summary' | 'runNotes' | 'scores' | 'vitals' | 'insights' | 'comparison' | 'auditNotes',
    string
  >
}

const isoTime = (ms: number): string => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')

export function buildLighthouseExportContent(
  input: LighthouseExportInput
): LighthouseExportContent {
  const t = input.t ?? lighthouseFallbackTranslate
  const formatTime = input.formatTime ?? isoTime
  const { overview } = input
  const { run } = overview
  const grouped = groupLighthouseNotes(input.notes, run.id)
  const toNotes = (key: string): LighthouseExportNote[] =>
    (grouped.get(key) ?? []).map((note) => ({
      author: lighthouseAuthorLabel(note.author, t),
      time: formatTime(note.createdAt),
      markdown: note.markdown
    }))
  const auditTitle = new Map(overview.audits.map((audit) => [audit.id, audit.title]))
  const insightAuditIds = new Set(overview.insights.flatMap((insight) => insight.auditIds))
  const device =
    run.device === 'mobile'
      ? t('auto.components.lighthouse.labels.mobile', 'Mobile')
      : t('auto.components.lighthouse.labels.desktop', 'Desktop')

  return {
    title: t('auto.components.lighthouse.export.title', 'Lighthouse overview'),
    url: overview.finalUrl || run.url,
    meta: [
      device,
      formatTime(run.finishedAt ?? run.startedAt),
      `Lighthouse ${overview.lighthouseVersion}`
    ]
      .filter(Boolean)
      .join(' · '),
    browserWarning:
      run.browser === 'electron'
        ? t(
            'auto.components.lighthouse.labels.electronWarning',
            'Chrome was not found, so this ran in a hidden Muster window. Scores may differ from PageSpeed Insights.'
          )
        : null,
    summary: input.summary?.markdown.trim()
      ? {
          author: lighthouseAuthorLabel(input.summary.author, t),
          time: formatTime(input.summary.updatedAt),
          markdown: input.summary.markdown
        }
      : null,
    runNotes: toNotes('run'),
    scores: LIGHTHOUSE_CATEGORIES.filter((category) => run.categories.includes(category)).map(
      (category: LighthouseCategory) => ({
        label: lighthouseCategoryLabel(category, t),
        percent: lighthouseScorePercent(run.scores[category]),
        band: lighthouseScoreBand(run.scores[category])
      })
    ),
    vitals: run.metrics
      ? lighthouseVisibleMetricIds(run.metrics).flatMap((id: LighthouseMetricId) => {
          const metric = run.metrics?.[id]
          if (!metric) {
            return []
          }
          const rating = lighthouseMetricRating(id, metric.value)
          return [
            {
              label: lighthouseMetricLabel(id, t),
              value: formatLighthouseMetricValue(id, metric.value),
              rating,
              ratingLabel: lighthouseMetricRatingLabel(rating, t),
              notes: toNotes(`metric:${id}`)
            }
          ]
        })
      : [],
    insights: overview.insights.map((insight) => ({
      title: insight.title,
      detail: insight.detail,
      severity: insight.severity,
      savings:
        [
          insight.savingsMs ? formatLighthouseMs(insight.savingsMs) : null,
          insight.savingsBytes ? formatLighthouseBytes(insight.savingsBytes) : null
        ]
          .filter(Boolean)
          .join(', ') || null,
      notes: insight.auditIds
        .map((id) => ({ audit: auditTitle.get(id) ?? id, notes: toNotes(`audit:${id}`) }))
        .filter((entry) => entry.notes.length > 0)
    })),
    comparison: buildComparison(input, t, formatTime),
    auditNotes: overview.audits
      .filter((audit) => !insightAuditIds.has(audit.id))
      .map((audit) => ({ audit: audit.title, notes: toNotes(`audit:${audit.id}`) }))
      .filter((entry) => entry.notes.length > 0),
    headings: {
      summary: t('auto.components.lighthouse.labels.summary', 'Summary'),
      runNotes: t('auto.components.lighthouse.labels.runNotes', 'Notes'),
      scores: t('auto.components.lighthouse.labels.scores', 'Scores'),
      vitals: t('auto.components.lighthouse.labels.vitals', 'Core Web Vitals'),
      insights: t('auto.components.lighthouse.labels.insights', 'Insights'),
      comparison: t('auto.components.lighthouse.labels.comparison', 'Compared with the last run'),
      auditNotes: t('auto.components.lighthouse.labels.auditNotes', 'Notes on audits')
    }
  }
}

function buildComparison(
  input: LighthouseExportInput,
  t: LighthouseTranslate,
  formatTime: (ms: number) => string
): LighthouseExportContent['comparison'] {
  const comparison = input.overview.comparison
  if (!comparison) {
    return null
  }
  const percent = (value: number | null): string => {
    const p = lighthouseScorePercent(value)
    return p === null ? '-' : String(p)
  }
  const rows: NonNullable<LighthouseExportContent['comparison']>['rows'] = []
  for (const category of LIGHTHOUSE_CATEGORIES) {
    const delta = comparison.scores[category]
    if (delta) {
      rows.push({
        label: lighthouseCategoryLabel(category, t),
        before: percent(delta.before),
        after: percent(delta.after),
        delta: formatLighthouseScoreDelta(delta.delta),
        direction: lighthouseDeltaDirection('score', delta.delta)
      })
    }
  }
  for (const id of ['lcp', 'cls', 'inp', 'tbt', 'fcp', 'si'] as const) {
    const delta = comparison.metrics[id]
    if (delta) {
      const value = (v: number | null): string =>
        v === null ? '-' : formatLighthouseMetricValue(id, v)
      rows.push({
        label: lighthouseMetricLabel(id, t),
        before: value(delta.before),
        after: value(delta.after),
        delta: formatLighthouseMetricDelta(id, delta.delta),
        direction: lighthouseDeltaDirection('metric', delta.delta)
      })
    }
  }
  return {
    since: t('auto.components.lighthouse.labels.comparedSince', 'Since the run on {{time}}', {
      time: formatTime(comparison.previousFinishedAt)
    }),
    rows
  }
}
