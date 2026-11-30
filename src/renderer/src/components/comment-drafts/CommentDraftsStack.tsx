// Drafts as a deck: one in full on top, the next two peeking out below; arrows or J/K move through it.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { BotsCommentDraftCard } from '../bots/BotsCommentDraftCard'
import { CommentDraftHeading, commentDraftTitle } from './CommentDraftHeading'
import { resolveStackIndex, stackKeyStep, stepStackIndex } from './comment-drafts-stack'

export function CommentDraftsStack({
  drafts,
  tasks
}: {
  drafts: BotsCommentDraft[]
  tasks: Record<number, BotsCommentDraftTask>
}): React.JSX.Element | null {
  const [currentId, setCurrentId] = useState<string | null>(drafts[0]?.id ?? null)
  const [lastIndex, setLastIndex] = useState(0)
  const ids = drafts.map((draft) => draft.id)
  const index = resolveStackIndex(ids, currentId, lastIndex)
  const total = drafts.length
  const top = drafts[index]
  if (!top) {
    return null
  }
  const behind = [1, 2]
    .map((offset) => drafts[(index + offset) % total])
    .filter((draft, i) => draft && i + 1 < total)

  const go = (step: 1 | -1): void => {
    const next = stepStackIndex(index, step, total)
    setLastIndex(next)
    setCurrentId(ids[next] ?? null)
  }

  return (
    <div
      className="flex flex-col gap-3 px-1.5 pt-1 outline-none"
      onKeyDown={(event) => {
        const step = stackKeyStep(event.nativeEvent)
        if (step !== 0 && total > 1) {
          event.preventDefault()
          go(step)
        }
      }}
    >
      <div className="relative" style={{ paddingBottom: `${behind.length * 8}px` }}>
        {/* Decorative edges of the next drafts, drawn behind the top card. */}
        {behind.map((draft, i) => (
          <button
            key={draft.id}
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => go(1)}
            className="absolute inset-x-0 bottom-0 h-10 rounded-lg border border-border bg-chat-raised"
            style={{
              transform: `translateY(${(i + 1) * 8 - behind.length * 8}px) scale(${1 - (i + 1) * 0.04})`,
              opacity: 1 - (i + 1) * 0.3,
              zIndex: 2 - i
            }}
            title={commentDraftTitle(draft, tasks[draft.taskId])}
          />
        ))}
        <article
          key={top.id}
          className="relative z-10 flex flex-col gap-1.5 rounded-lg border border-border bg-chat-raised px-3 py-3 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
        >
          <div className="flex flex-col gap-0.5">
            <CommentDraftHeading draft={top} task={tasks[top.taskId]} />
          </div>
          <BotsCommentDraftCard draft={top} task={tasks[top.taskId]} bare expanded />
        </article>
      </div>
      {total > 1 ? (
        <div className="flex items-center justify-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => go(-1)}
            aria-label={translate('auto.components.commentDrafts.stackPrevious', 'Previous draft')}
          >
            <ChevronLeft />
          </Button>
          <span className="text-xs text-chat-ink-tertiary tabular-nums">
            {translate('auto.components.commentDrafts.stackPosition', '{{value0}} of {{value1}}', {
              value0: index + 1,
              value1: total
            })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => go(1)}
            aria-label={translate('auto.components.commentDrafts.stackNext', 'Next draft')}
          >
            <ChevronRight />
          </Button>
        </div>
      ) : null}
    </div>
  )
}
