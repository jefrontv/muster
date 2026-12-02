// Core Web Vitals as dense rows: value, pass band, change since the last run, and notes.
import type React from 'react'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseComparison } from '../../../../shared/lighthouse-overview-types'
import type { LighthouseMetricId, LighthouseMetrics } from '../../../../shared/lighthouse-types'
import {
  formatLighthouseMetricDelta,
  formatLighthouseMetricValue,
  LIGHTHOUSE_METRIC_THRESHOLDS,
  lighthouseDeltaDirection,
  lighthouseMetricLabel,
  lighthouseMetricRating,
  lighthouseMetricRatingLabel,
  lighthouseVisibleMetricIds
} from '../../../../shared/lighthouse-export-ratings'
import { DELTA_TEXT, METRIC_RATING_CHIP, METRIC_RATING_TEXT } from './lighthouse-band-classes'
import { LighthouseNoteCount, LighthouseNotes } from './LighthouseNotes'

function VitalRow({
  id,
  value,
  delta
}: {
  id: LighthouseMetricId
  value: number
  delta: number | null
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const rating = lighthouseMetricRating(id, value)
  const threshold = LIGHTHOUSE_METRIC_THRESHOLDS[id]
  const direction = lighthouseDeltaDirection('metric', delta)
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="grid w-full grid-cols-[1rem_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent sm:grid-cols-[1rem_minmax(0,1fr)_6rem_9rem_5rem]"
      >
        <ChevronRight
          className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-90')}
        />
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm">{lighthouseMetricLabel(id, translate)}</span>
          <LighthouseNoteCount target={{ kind: 'metric', metricId: id }} />
        </span>
        <span
          className={cn(
            'text-right text-sm font-semibold tabular-nums',
            METRIC_RATING_TEXT[rating]
          )}
        >
          {formatLighthouseMetricValue(id, value)}
        </span>
        <span
          className={cn(
            'justify-self-start rounded-full border px-2 text-[11px] font-medium',
            METRIC_RATING_CHIP[rating]
          )}
        >
          {lighthouseMetricRatingLabel(rating, translate)}
        </span>
        <span
          className={cn('hidden text-right text-xs tabular-nums sm:block', DELTA_TEXT[direction])}
        >
          {delta === null ? '' : formatLighthouseMetricDelta(id, delta)}
        </span>
      </button>
      {open ? (
        <div className="space-y-2 pb-3 pl-9 pr-2">
          <p className="text-xs text-muted-foreground">
            {translate(
              'auto.components.lighthouse.LighthouseVitals.thresholds',
              'Good at {{good}} or less, poor above {{poor}}.',
              {
                good: formatLighthouseMetricValue(id, threshold.good),
                poor: formatLighthouseMetricValue(id, threshold.poor)
              }
            )}
          </p>
          <LighthouseNotes target={{ kind: 'metric', metricId: id }} />
        </div>
      ) : null}
    </li>
  )
}

export function LighthouseVitals({
  metrics,
  comparison
}: {
  metrics: LighthouseMetrics
  comparison: LighthouseComparison | null
}): React.JSX.Element {
  return (
    <ul data-testid="lighthouse-vitals">
      {lighthouseVisibleMetricIds(metrics).map((id) => {
        const metric = metrics[id]
        return metric ? (
          <VitalRow
            key={id}
            id={id}
            value={metric.value}
            delta={comparison?.metrics[id]?.delta ?? null}
          />
        ) : null
      })}
    </ul>
  )
}
