// Every audit, by category then by result; passed and not-applicable start collapsed.
import type React from 'react'
import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { LighthouseAuditSummary } from '../../../../shared/lighthouse-overview-types'
import type { LighthouseRunRecord } from '../../../../shared/lighthouse-types'
import {
  lighthouseCategoryLabel,
  lighthouseScoreBand,
  lighthouseScorePercent
} from '../../../../shared/lighthouse-export-ratings'
import { groupLighthouseAudits, type LighthouseAuditGroupId } from './lighthouse-audit-groups'
import { SCORE_BAND_TEXT } from './lighthouse-band-classes'
import { LighthouseAuditRow } from './LighthouseAuditRow'

function groupLabel(id: LighthouseAuditGroupId): string {
  switch (id) {
    case 'failed':
      return translate('auto.components.lighthouse.LighthouseAuditList.failed', 'Failed')
    case 'warnings':
      return translate(
        'auto.components.lighthouse.LighthouseAuditList.warnings',
        'Warnings and diagnostics'
      )
    case 'passed':
      return translate('auto.components.lighthouse.LighthouseAuditList.passed', 'Passed')
    case 'other':
      return translate(
        'auto.components.lighthouse.LighthouseAuditList.other',
        'Manual checks and not applicable'
      )
  }
}

function AuditGroup({
  id,
  audits
}: {
  id: LighthouseAuditGroupId
  audits: LighthouseAuditSummary[]
}): React.JSX.Element {
  const [open, setOpen] = useState(id === 'failed' || id === 'warnings')
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent"
      >
        <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
        <span className="font-medium">{groupLabel(id)}</span>
        <span className="tabular-nums">{audits.length}</span>
      </button>
      {open ? (
        <ul className="ml-2">
          {audits.map((audit) => (
            <LighthouseAuditRow key={audit.id} audit={audit} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export function lighthouseCategoryAnchorId(category: string): string {
  return `lighthouse-category-${category}`
}

export function LighthouseAuditList({
  run,
  audits
}: {
  run: LighthouseRunRecord
  audits: LighthouseAuditSummary[]
}): React.JSX.Element {
  const grouped = useMemo(
    () => groupLighthouseAudits(audits, run.categories),
    [audits, run.categories]
  )
  return (
    <div className="space-y-6">
      {grouped.map(({ category, groups }) => {
        const score = run.scores[category]
        return (
          <div
            key={category}
            id={lighthouseCategoryAnchorId(category)}
            className="scroll-mt-4 space-y-1"
          >
            <h3 className="flex items-baseline gap-2 px-2 text-sm font-semibold">
              {lighthouseCategoryLabel(category, translate)}
              <span className={cn('tabular-nums', SCORE_BAND_TEXT[lighthouseScoreBand(score)])}>
                {lighthouseScorePercent(score) ?? '–'}
              </span>
            </h3>
            {groups.map((group) => (
              <AuditGroup key={group.id} id={group.id} audits={group.audits} />
            ))}
          </div>
        )
      })}
    </div>
  )
}
