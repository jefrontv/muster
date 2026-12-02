// Score bands, Core Web Vitals ratings and value formatting shared by the Lighthouse tab and its exports.
import type { LighthouseCategory, LighthouseMetricId, LighthouseMetrics } from './lighthouse-types'

/** translate()-shaped, so shared builders can run in tests without i18n. */
export type LighthouseTranslate = (
  key: string,
  fallback: string,
  options?: Record<string, string | number>
) => string

export const lighthouseFallbackTranslate: LighthouseTranslate = (_key, fallback, options) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    options && name in options ? String(options[name]) : match
  )

export type LighthouseScoreBand = 'good' | 'average' | 'poor' | 'none'

/** Lighthouse's own bands: 0-49 poor, 50-89 needs work, 90-100 good. */
export function lighthouseScoreBand(score: number | null | undefined): LighthouseScoreBand {
  const percent = lighthouseScorePercent(score)
  if (percent === null) {
    return 'none'
  }
  if (percent >= 90) {
    return 'good'
  }
  return percent >= 50 ? 'average' : 'poor'
}

export function lighthouseScorePercent(score: number | null | undefined): number | null {
  return typeof score === 'number' && Number.isFinite(score) ? Math.round(score * 100) : null
}

export type LighthouseMetricRating = 'good' | 'needs-improvement' | 'poor'

/** web.dev thresholds: at or under good passes, over poor fails. */
export const LIGHTHOUSE_METRIC_THRESHOLDS: Record<
  LighthouseMetricId,
  { good: number; poor: number }
> = {
  lcp: { good: 2500, poor: 4000 },
  cls: { good: 0.1, poor: 0.25 },
  inp: { good: 200, poor: 500 },
  tbt: { good: 200, poor: 600 },
  fcp: { good: 1800, poor: 3000 },
  si: { good: 3400, poor: 5800 }
}

export function lighthouseMetricRating(
  id: LighthouseMetricId,
  value: number
): LighthouseMetricRating {
  const { good, poor } = LIGHTHOUSE_METRIC_THRESHOLDS[id]
  if (value <= good) {
    return 'good'
  }
  return value <= poor ? 'needs-improvement' : 'poor'
}

/** LCP, CLS, INP (or TBT when the lab run measured no INP), FCP, SI. */
export function lighthouseVisibleMetricIds(metrics: LighthouseMetrics): LighthouseMetricId[] {
  return ['lcp', 'cls', metrics.inp ? 'inp' : 'tbt', 'fcp', 'si']
}

export function formatLighthouseMs(ms: number): string {
  if (Math.abs(ms) < 1000) {
    return `${Math.round(ms)} ms`
  }
  return `${(ms / 1000).toFixed(1)} s`
}

export function formatLighthouseMetricValue(id: LighthouseMetricId, value: number): string {
  return id === 'cls' ? String(Number(value.toFixed(3))) : formatLighthouseMs(value)
}

export function formatLighthouseBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KiB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
}

export type LighthouseDeltaDirection = 'better' | 'worse' | 'same'

/** Scores improve upwards, metrics (times, CLS) downwards. */
export function lighthouseDeltaDirection(
  kind: 'score' | 'metric',
  delta: number | null
): LighthouseDeltaDirection {
  if (delta === null || delta === 0) {
    return 'same'
  }
  const up = delta > 0
  return (kind === 'score') === up ? 'better' : 'worse'
}

export function formatLighthouseScoreDelta(delta: number | null): string {
  const points = delta === null ? 0 : Math.round(delta * 100)
  return points > 0 ? `+${points}` : String(points)
}

export function formatLighthouseMetricDelta(id: LighthouseMetricId, delta: number | null): string {
  if (delta === null || delta === 0) {
    return '0'
  }
  const sign = delta > 0 ? '+' : '-'
  return `${sign}${formatLighthouseMetricValue(id, Math.abs(delta))}`
}

export function lighthouseCategoryLabel(
  category: LighthouseCategory,
  t: LighthouseTranslate
): string {
  switch (category) {
    case 'performance':
      return t('auto.components.lighthouse.labels.performance', 'Performance')
    case 'accessibility':
      return t('auto.components.lighthouse.labels.accessibility', 'Accessibility')
    case 'best-practices':
      return t('auto.components.lighthouse.labels.bestPractices', 'Best practices')
    case 'seo':
      return t('auto.components.lighthouse.labels.seo', 'SEO')
  }
}

export function lighthouseMetricLabel(id: LighthouseMetricId, t: LighthouseTranslate): string {
  switch (id) {
    case 'lcp':
      return t('auto.components.lighthouse.labels.lcp', 'Largest Contentful Paint')
    case 'cls':
      return t('auto.components.lighthouse.labels.cls', 'Cumulative Layout Shift')
    case 'inp':
      return t('auto.components.lighthouse.labels.inp', 'Interaction to Next Paint')
    case 'tbt':
      return t('auto.components.lighthouse.labels.tbt', 'Total Blocking Time')
    case 'fcp':
      return t('auto.components.lighthouse.labels.fcp', 'First Contentful Paint')
    case 'si':
      return t('auto.components.lighthouse.labels.si', 'Speed Index')
  }
}

export function lighthouseMetricRatingLabel(
  rating: LighthouseMetricRating,
  t: LighthouseTranslate
): string {
  switch (rating) {
    case 'good':
      return t('auto.components.lighthouse.labels.ratingGood', 'Good')
    case 'needs-improvement':
      return t('auto.components.lighthouse.labels.ratingNeedsImprovement', 'Needs improvement')
    case 'poor':
      return t('auto.components.lighthouse.labels.ratingPoor', 'Poor')
  }
}
