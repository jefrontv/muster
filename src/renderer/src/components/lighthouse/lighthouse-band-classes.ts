// Status token classes for Lighthouse bands, ratings and deltas (docs/STYLEGUIDE.md state colours).
import type {
  LighthouseDeltaDirection,
  LighthouseMetricRating,
  LighthouseScoreBand
} from '../../../../shared/lighthouse-export-ratings'

export const SCORE_BAND_TEXT: Record<LighthouseScoreBand, string> = {
  good: 'text-status-success',
  average: 'text-status-attention',
  poor: 'text-status-danger',
  none: 'text-muted-foreground'
}

export const METRIC_RATING_TEXT: Record<LighthouseMetricRating, string> = {
  good: 'text-status-success',
  'needs-improvement': 'text-status-attention',
  poor: 'text-status-danger'
}

export const METRIC_RATING_CHIP: Record<LighthouseMetricRating, string> = {
  good: 'border-status-success-border bg-status-success-background text-status-success-ink',
  'needs-improvement':
    'border-status-attention-border bg-status-attention-background text-status-attention-ink',
  poor: 'border-status-danger-border bg-status-danger-background text-status-danger'
}

export const DELTA_TEXT: Record<LighthouseDeltaDirection, string> = {
  better: 'text-status-success',
  worse: 'text-status-danger',
  same: 'text-muted-foreground'
}
