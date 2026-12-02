// Header button for the timed-release queue: a faint ring that fills until the next post, with the queue size inside.
import type React from 'react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { QueuedCommentDraft } from '../../../../shared/comment-draft-release'
import { formatCountdown, useNow } from './CommentDraftsQueuedList'

// Traces the button edge so it matches the filled icon buttons beside it.
const RADIUS = 11.25
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function CommentDraftQueueTimer({
  entries,
  paused,
  open,
  onToggle
}: {
  entries: QueuedCommentDraft[]
  paused: string | null
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const now = useNow(1000)
  const next = entries.reduce((soonest, entry) =>
    entry.releaseAt < soonest.releaseAt ? entry : soonest
  )
  const span = Math.max(1, next.releaseAt - next.actionedAt)
  const elapsed = Math.min(1, Math.max(0, 1 - (next.releaseAt - now) / span))
  const label =
    paused ??
    translate(
      'auto.components.commentDrafts.queued.timerLabel',
      '{{value0}} queued, next in {{value1}}',
      { value0: entries.length, value1: formatCountdown(next.releaseAt - now) }
    )

  return (
    <button
      type="button"
      aria-pressed={open}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className={cn(
        'relative flex size-6 shrink-0 items-center justify-center rounded-full transition-colors',
        open
          ? 'bg-foreground/[0.1] text-foreground'
          : paused
            ? 'text-status-attention-ink hover:bg-status-attention-background'
            : 'text-chat-ink-secondary hover:bg-foreground/[0.06] hover:text-foreground'
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="absolute inset-0 size-6">
        <circle
          cx="12"
          cy="12"
          r={RADIUS}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.15"
          strokeWidth="1"
        />
        {elapsed > 0.01 ? (
          <circle
            cx="12"
            cy="12"
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - elapsed)}
            transform="rotate(-90 12 12)"
            className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
          />
        ) : null}
      </svg>
      <span
        className={cn(
          'relative leading-none font-medium tabular-nums',
          entries.length > 9 ? 'text-[8px]' : 'text-[9px]'
        )}
      >
        {entries.length > 99 ? '99' : entries.length}
      </span>
    </button>
  )
}
