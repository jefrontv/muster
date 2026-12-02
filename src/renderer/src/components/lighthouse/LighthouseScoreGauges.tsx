// The four category scores as rings, banded 0-49 / 50-89 / 90-100.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseRunRecord } from '../../../../shared/lighthouse-types'
import { LIGHTHOUSE_CATEGORIES } from '../../../../shared/lighthouse-types'
import {
  lighthouseCategoryLabel,
  lighthouseScoreBand,
  lighthouseScorePercent
} from '../../../../shared/lighthouse-export-ratings'
import { SCORE_BAND_TEXT } from './lighthouse-band-classes'

const RADIUS = 30
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function Gauge({
  label,
  score,
  onSelect
}: {
  label: string
  score: number | null | undefined
  onSelect: () => void
}): React.JSX.Element {
  const percent = lighthouseScorePercent(score)
  const band = lighthouseScoreBand(score)
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      data-testid="lighthouse-gauge"
      data-band={band}
    >
      <svg viewBox="0 0 72 72" className={cn('size-[72px] -rotate-90', SCORE_BAND_TEXT[band])}>
        <circle cx="36" cy="36" r={RADIUS} fill="none" strokeWidth="5" className="stroke-border" />
        {percent !== null ? (
          <circle
            cx="36"
            cy="36"
            r={RADIUS}
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            stroke="currentColor"
            strokeDasharray={`${(percent / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          />
        ) : null}
        <text
          x="36"
          y="36"
          textAnchor="middle"
          dominantBaseline="central"
          transform="rotate(90 36 36)"
          className="fill-current text-xl font-semibold tabular-nums"
        >
          {percent ?? '–'}
        </text>
      </svg>
      <span className="text-xs text-foreground">{label}</span>
    </button>
  )
}

export function LighthouseScoreGauges({
  run,
  onSelectCategory
}: {
  run: LighthouseRunRecord
  onSelectCategory: (category: string) => void
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {LIGHTHOUSE_CATEGORIES.filter((category) => run.categories.includes(category)).map(
        (category) => (
          <Gauge
            key={category}
            label={lighthouseCategoryLabel(category, translate)}
            score={run.scores[category]}
            onSelect={() => onSelectCategory(category)}
          />
        )
      )}
    </div>
  )
}
