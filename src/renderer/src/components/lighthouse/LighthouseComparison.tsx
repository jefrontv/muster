// Score and metric changes since the previous run of the same URL and device.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseOverview } from '../../../../shared/lighthouse-overview-types'
import { buildLighthouseExportContent } from '../../../../shared/lighthouse-export-content'
import { DELTA_TEXT } from './lighthouse-band-classes'
import { formatLighthouseNoteTime } from './lighthouse-notes-context'

export function LighthouseComparison({
  overview,
  onOpenRun
}: {
  overview: LighthouseOverview
  onOpenRun: (runId: string) => void
}): React.JSX.Element | null {
  const comparison = buildLighthouseExportContent({
    overview,
    summary: null,
    notes: [],
    t: translate,
    formatTime: formatLighthouseNoteTime
  }).comparison
  if (!comparison || !overview.comparison || comparison.rows.length === 0) {
    return null
  }
  const previousRunId = overview.comparison.previousRunId
  return (
    <div className="space-y-2" data-testid="lighthouse-comparison">
      <button
        type="button"
        className="text-xs text-muted-foreground underline-offset-2 hover:underline"
        onClick={() => onOpenRun(previousRunId)}
      >
        {comparison.since}
      </button>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="py-1 text-left font-medium" />
            <th className="py-1 text-right font-medium">
              {translate('auto.components.lighthouse.LighthouseComparison.before', 'Before')}
            </th>
            <th className="py-1 text-right font-medium">
              {translate('auto.components.lighthouse.LighthouseComparison.now', 'Now')}
            </th>
            <th className="py-1 text-right font-medium">
              {translate('auto.components.lighthouse.LighthouseComparison.change', 'Change')}
            </th>
          </tr>
        </thead>
        <tbody>
          {comparison.rows.map((row) => (
            <tr key={row.label} className="border-t border-border">
              <td className="py-1.5">{row.label}</td>
              <td className="py-1.5 text-right text-muted-foreground tabular-nums">{row.before}</td>
              <td className="py-1.5 text-right tabular-nums">{row.after}</td>
              <td
                className={cn(
                  'py-1.5 text-right font-medium tabular-nums',
                  DELTA_TEXT[row.direction]
                )}
                data-direction={row.direction}
              >
                {row.delta}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
