// Ranked insights worked out from the report, each opening onto the audits behind it.
import type React from 'react'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import CommentMarkdown from '@/components/sidebar/CommentMarkdown'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type {
  LighthouseAuditSummary,
  LighthouseInsight
} from '../../../../shared/lighthouse-overview-types'
import {
  formatLighthouseBytes,
  formatLighthouseMs
} from '../../../../shared/lighthouse-export-ratings'
import { LighthouseAuditRow } from './LighthouseAuditRow'

const SEVERITY_DOT: Record<LighthouseInsight['severity'], string> = {
  high: 'bg-status-danger',
  medium: 'bg-status-attention',
  low: 'bg-muted-foreground'
}

function savingsText(insight: LighthouseInsight): string | null {
  const parts = [
    insight.savingsMs ? formatLighthouseMs(insight.savingsMs) : null,
    insight.savingsBytes ? formatLighthouseBytes(insight.savingsBytes) : null
  ].filter(Boolean)
  return parts.length > 0
    ? translate('auto.components.lighthouse.LighthouseInsights.saves', 'Saves about {{amount}}', {
        amount: parts.join(', ')
      })
    : null
}

function InsightItem({
  insight,
  rank,
  audits
}: {
  insight: LighthouseInsight
  rank: number
  audits: LighthouseAuditSummary[]
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const savings = savingsText(insight)
  return (
    <li className="border-b border-border last:border-b-0" data-testid="lighthouse-insight">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        disabled={audits.length === 0}
        className="flex w-full items-center gap-3 rounded-lg px-2 pt-2 pb-0.5 text-left enabled:hover:bg-accent"
      >
        <span className="w-4 text-right text-xs text-muted-foreground tabular-nums">{rank}</span>
        <span className={cn('size-2 shrink-0 rounded-full', SEVERITY_DOT[insight.severity])} />
        <span className="min-w-0 flex-1 text-sm font-medium">{insight.title}</span>
        {savings ? <span className="shrink-0 text-xs text-muted-foreground">{savings}</span> : null}
        {audits.length > 0 ? (
          <ChevronRight
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90'
            )}
          />
        ) : null}
      </button>
      <CommentMarkdown
        content={insight.detail}
        className="pr-2 pb-2 pl-14 text-xs text-muted-foreground"
      />
      {open ? (
        <ul className="mb-2 ml-9 rounded-lg border border-border">
          {audits.map((audit) => (
            <LighthouseAuditRow key={audit.id} audit={audit} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function LighthouseInsights({
  insights,
  audits
}: {
  insights: LighthouseInsight[]
  audits: LighthouseAuditSummary[]
}): React.JSX.Element {
  if (insights.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {translate(
          'auto.components.lighthouse.LighthouseInsights.empty',
          'Nothing stands out on this run.'
        )}
      </p>
    )
  }
  const byId = new Map(audits.map((audit) => [audit.id, audit]))
  return (
    <ol>
      {insights.map((insight, index) => (
        <InsightItem
          key={insight.id}
          insight={insight}
          rank={index + 1}
          audits={insight.auditIds.flatMap((id) => {
            const audit = byId.get(id)
            return audit ? [audit] : []
          })}
        />
      ))}
    </ol>
  )
}
