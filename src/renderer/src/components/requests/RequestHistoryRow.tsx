// One sent request in the Recent list, with when it was sent and how it went on hover.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { RequestHistoryEntry } from '../../../../shared/requests-types'
import { formatDuration, statusTone, type StatusTone } from './request-response-view'
import { formatSentAgo, formatSentAt } from './request-history-time'

const TONE_TEXT: Record<StatusTone, string> = {
  success: 'text-status-success',
  attention: 'text-status-attention',
  danger: 'text-status-danger',
  info: 'text-status-info'
}

// Why: the tooltip is inverted, so status text colours tuned for the dark sidebar wash out there.
const TONE_DOT: Record<StatusTone, string> = {
  success: 'bg-status-success',
  attention: 'bg-status-attention',
  danger: 'bg-status-danger',
  info: 'bg-status-info'
}

function historyLabel(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
}

type Props = {
  entry: RequestHistoryEntry
  rowClassName: string
  method: React.ReactNode
  onOpen: () => void
}

export function RequestHistoryRow({
  entry,
  rowClassName,
  method,
  onOpen
}: Props): React.JSX.Element {
  const toneKey: StatusTone = entry.status === null ? 'danger' : statusTone(entry.status)
  const tone = TONE_TEXT[toneKey]
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className={rowClassName} onClick={onOpen}>
          {method}
          <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
            {historyLabel(entry.url)}
          </span>
          <span className={cn('shrink-0 text-2xs tabular-nums', tone)}>{entry.status ?? '—'}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" align="start" className="flex max-w-sm flex-col gap-1">
        <span className="font-mono break-all">
          {entry.method} {entry.url}
        </span>
        <span>
          {translate('auto.components.requests.RequestHistoryRow.sent', 'Sent {{value0}}', {
            value0: formatSentAt(entry.sentAt)
          })}{' '}
          ({formatSentAgo(entry.sentAt, Date.now())})
        </span>
        <span className="flex items-center gap-1.5">
          <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[toneKey])} aria-hidden />
          {entry.status === null
            ? (entry.error ??
              translate('auto.components.requests.RequestHistoryRow.noResponse', 'No response'))
            : translate(
                'auto.components.requests.RequestHistoryRow.result',
                '{{value0}} in {{value1}}',
                {
                  value0: String(entry.status),
                  value1: formatDuration(entry.durationMs)
                }
              )}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
