// Drafts waiting for their timed release: when each goes, with +1 min, Cancel and Send now.
import { ArrowLeft, CircleAlert, Timer } from 'lucide-react'
import type React from 'react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import type { BotsCommentDraftTask } from '../../../../shared/bots-comment-draft-types'
import {
  entryKind,
  type DraftKind,
  type QueuedCommentDraft
} from '../../../../shared/comment-draft-release'
import type { CommentDraftQueueFeed } from './comment-draft-queue-feed'

export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}

function actionLabel(entry: QueuedCommentDraft): string {
  if (entryKind(entry) === 'task') {
    return translate('auto.components.taskDrafts.queued.create', 'Create task')
  }
  return entry.reassignName
    ? translate(
        'auto.components.commentDrafts.queued.postReassign',
        'Post, reassign to {{value0}}',
        {
          value0: entry.reassignName
        }
      )
    : translate('auto.components.commentDrafts.queued.post', 'Post')
}

/** Matches the task title, task number, comment text and who it hands back to. */
export function filterQueuedDrafts(
  entries: readonly QueuedCommentDraft[],
  tasks: Record<number, BotsCommentDraftTask>,
  query: string
): QueuedCommentDraft[] {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return [...entries]
  }
  return entries.filter((entry) => {
    const task = tasks[entry.taskId]
    return [entry.preview, entry.reassignName, task?.title, task?.projectName, task?.taskNumber]
      .filter((part) => part !== undefined && part !== null)
      .some((part) => String(part).toLowerCase().includes(needle))
  })
}

function QueuedRow({
  entry,
  task,
  now
}: {
  entry: QueuedCommentDraft
  task: BotsCommentDraftTask | undefined
  now: number
}): React.JSX.Element {
  const due = entry.releaseAt <= now
  const span = Math.max(1, entry.releaseAt - entry.actionedAt)
  const elapsed = Math.min(1, Math.max(0, (now - entry.actionedAt) / span))
  const title = task?.title ?? entry.preview
  const meta = [actionLabel(entry), task?.taskNumber ? `#${task.taskNumber}` : null]
    .filter(Boolean)
    .join(' · ')
  return (
    <li className="rounded-lg border border-chat-line-2 px-3 pt-2.5 pb-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-foreground">{title}</p>
          <p className="truncate text-2xs text-chat-ink-tertiary">{meta}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-2xs font-medium text-chat-ink-secondary tabular-nums">
          <Timer className="size-3" aria-hidden />
          {due
            ? translate('auto.components.commentDrafts.queued.sending', 'Sending')
            : formatCountdown(entry.releaseAt - now)}
        </span>
      </div>
      {task?.title ? (
        <p className="mt-1.5 line-clamp-2 text-xs text-chat-ink-secondary">{entry.preview}</p>
      ) : null}
      <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-foreground/[0.06]" aria-hidden>
        <div
          className="h-full rounded-full bg-foreground/30 transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
          style={{ width: `${elapsed * 100}%` }}
        />
      </div>
      <div className="mt-1.5 flex items-center justify-end gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-chat-ink-secondary"
          onClick={() => void window.api.bots.delayQueuedCommentDraft(entry.draftId)}
        >
          {translate('auto.components.commentDrafts.queued.addMinute', '+1 min')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-chat-ink-secondary"
          onClick={() => void window.api.bots.cancelQueuedCommentDraft(entry.draftId)}
        >
          {translate('auto.components.commentDrafts.queued.cancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() => void window.api.bots.releaseQueuedCommentDraftNow(entry.draftId)}
        >
          {translate('auto.components.commentDrafts.queued.sendNow', 'Send now')}
        </Button>
      </div>
    </li>
  )
}

export function CommentDraftsQueuedList({
  feed,
  kind = 'comment',
  query = '',
  onBack
}: {
  feed: CommentDraftQueueFeed
  kind?: DraftKind
  query?: string
  onBack: () => void
}): React.JSX.Element {
  const now = useNow(1000)
  const all = feed.entries
    .filter((entry) => entryKind(entry) === kind)
    .sort((a, b) => a.releaseAt - b.releaseAt)
  const entries = filterQueuedDrafts(all, feed.tasks, query)
  const next = all[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 pr-3 pb-2 pl-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onBack}
          className="text-chat-ink-tertiary hover:text-foreground"
        >
          <ArrowLeft />
          {translate('auto.components.commentDrafts.queued.back', 'Drafts')}
        </Button>
        {next ? (
          <span className="min-w-0 truncate text-2xs text-chat-ink-tertiary tabular-nums">
            {translate('auto.components.commentDrafts.queued.next', 'Next in {{value0}}', {
              value0: formatCountdown(next.releaseAt - now)
            })}
          </span>
        ) : null}
        {all.length > 0 ? (
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-chat-ink-secondary"
              onClick={() => void window.api.bots.cancelAllQueuedCommentDrafts(kind)}
            >
              {translate('auto.components.commentDrafts.queued.cancelAll', 'Cancel all')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-chat-ink-secondary"
              onClick={() => void window.api.bots.releaseAllQueuedCommentDrafts(kind)}
            >
              {translate('auto.components.commentDrafts.queued.sendAll', 'Send all now')}
            </Button>
          </div>
        ) : null}
      </div>
      {feed.paused ? (
        <p
          role="status"
          className="mx-3 mb-2 flex items-start gap-1.5 rounded-md bg-status-attention-background px-2 py-1.5 text-xs text-status-attention-ink"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {translate(
              'auto.components.commentDrafts.queued.paused',
              'Paused: {{value0}} Retrying every minute.',
              { value0: feed.paused }
            )}
          </span>
        </p>
      ) : null}
      {entries.length === 0 ? (
        <p role="status" className="px-6 pt-10 text-center text-xs text-chat-ink-tertiary">
          {query.trim()
            ? translate(
                'auto.components.commentDrafts.queued.noMatches',
                'No queued drafts match "{{value0}}"',
                {
                  value0: query.trim()
                }
              )
            : translate(
                'auto.components.commentDrafts.queued.empty',
                'Nothing queued. Queued posts wait here until they send.'
              )}
        </p>
      ) : (
        <ol className="scrollbar-sleek min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1.5 pb-3">
          {entries.map((entry) => (
            <QueuedRow
              key={entry.draftId}
              entry={entry}
              task={feed.tasks[entry.taskId]}
              now={now}
            />
          ))}
        </ol>
      )}
    </div>
  )
}
