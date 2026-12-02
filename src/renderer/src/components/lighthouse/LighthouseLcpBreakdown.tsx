// The LCP element and how its time splits into server, load delay, load time and render delay.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseLcpBreakdown as Breakdown } from '../../../../shared/lighthouse-overview-types'
import { formatLighthouseMs } from '../../../../shared/lighthouse-export-ratings'

// Phases are categories, not states, so they take the chart palette.
const PHASE_FILL = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4']

export function LighthouseLcpBreakdown({ lcp }: { lcp: Breakdown }): React.JSX.Element {
  const total = lcp.phases.reduce((sum, phase) => sum + Math.max(0, phase.ms), 0)
  return (
    <div className="space-y-3" data-testid="lighthouse-lcp">
      {lcp.element ? (
        <div className="space-y-0.5">
          <div className="text-xs text-muted-foreground">
            {translate('auto.components.lighthouse.LighthouseLcpBreakdown.element', 'LCP element')}
          </div>
          <div className="text-sm">{lcp.element.nodeLabel}</div>
          {lcp.element.snippet ? (
            <code
              className="block truncate font-mono text-xs text-muted-foreground"
              title={lcp.element.snippet}
            >
              {lcp.element.snippet}
            </code>
          ) : null}
        </div>
      ) : null}
      {total > 0 ? (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-foreground/[0.05]">
            {lcp.phases.map((phase, index) => (
              <div
                key={phase.id}
                className={cn('h-full', PHASE_FILL[index % PHASE_FILL.length])}
                style={{ width: `${(Math.max(0, phase.ms) / total) * 100}%` }}
                title={`${phase.label}: ${formatLighthouseMs(phase.ms)}`}
              />
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            {lcp.phases.map((phase, index) => (
              <li key={phase.id} className="flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    PHASE_FILL[index % PHASE_FILL.length]
                  )}
                />
                <span className="min-w-0 truncate text-muted-foreground">{phase.label}</span>
                <span className="ml-auto tabular-nums">{formatLighthouseMs(phase.ms)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}
