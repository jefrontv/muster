// Drafts as a deck: one in full on top, the next two peeking out below. Wheel, swipe, J/K or arrows flip it.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type {
  BotsCommentDraft,
  BotsCommentDraftTask
} from '../../../../shared/bots-comment-draft-types'
import { BotsCommentDraftCard } from '../bots/BotsCommentDraftCard'
import { CommentDraftHeading, commentDraftTitle } from './CommentDraftHeading'
import { resolveStackIndex, stackKeyStep, stepStackIndex } from './comment-drafts-stack'
import { useCommentDraftsStackWheel } from './use-comment-drafts-stack-wheel'

const MAX_DOTS = 12
// Surfaces sit on the sidebar colour so every theme keeps its own palette; borders give the depth.
const CARD_SURFACE = 'rounded-lg border border-border bg-sidebar'
// Rolodex flip: forward folds the top card down off its bottom edge onto the one behind;
// back flips the previous card up into place. Only one card moves at a time.
const FOLD = 'rotateX(-92deg)'
const FLIP_AWAY_MS = 260
const FLIP_IN_MS = 340

function flipDeck(
  step: 1 | -1,
  moving: HTMLElement | null,
  revealed: HTMLElement | null
): Animation | null {
  if (!moving || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return null
  }
  if (step === 1) {
    revealed?.animate(
      [
        { transform: 'translateY(6px) scale(0.97)', opacity: 0.6 },
        { transform: 'none', opacity: 1 }
      ],
      { duration: FLIP_AWAY_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
    )
    return moving.animate(
      [
        { transform: 'rotateX(0deg)', opacity: 1 },
        { transform: 'rotateX(-60deg)', opacity: 1, offset: 0.65 },
        { transform: FOLD, opacity: 0 }
      ],
      { duration: FLIP_AWAY_MS, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' }
    )
  }
  return moving.animate(
    [
      { transform: FOLD, opacity: 0 },
      { transform: 'rotateX(-60deg)', opacity: 1, offset: 0.3 },
      { transform: 'rotateX(0deg)', opacity: 1 }
    ],
    { duration: FLIP_IN_MS, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' }
  )
}

function DraftFace({
  draft,
  task
}: {
  draft: BotsCommentDraft
  task: BotsCommentDraftTask | undefined
}): React.JSX.Element {
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <CommentDraftHeading draft={draft} task={task} />
      </div>
      <BotsCommentDraftCard draft={draft} task={task} bare expanded />
    </>
  )
}

export function CommentDraftsStack({
  drafts,
  tasks
}: {
  drafts: BotsCommentDraft[]
  tasks: Record<number, BotsCommentDraftTask>
}): React.JSX.Element | null {
  const [currentId, setCurrentId] = useState<string | null>(drafts[0]?.id ?? null)
  const [lastIndex, setLastIndex] = useState(0)
  const [flip, setFlip] = useState<{ id: number; step: 1 | -1; leaving: BotsCommentDraft } | null>(
    null
  )
  const rootRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLElement>(null)
  const leavingRef = useRef<HTMLElement>(null)
  const ids = drafts.map((draft) => draft.id)
  const index = resolveStackIndex(ids, currentId, lastIndex)
  const total = drafts.length
  const top = drafts[index]

  const goTo = (next: number, step: 1 | -1): void => {
    if (!top || next === index) {
      return
    }
    setFlip((previous) => ({ id: (previous?.id ?? 0) + 1, step, leaving: top }))
    setLastIndex(next)
    setCurrentId(ids[next] ?? null)
  }
  const go = (step: 1 | -1): void => goTo(stepStackIndex(index, step, total), step)

  useCommentDraftsStackWheel(rootRef, total > 1, go)

  useLayoutEffect(() => {
    if (!flip) {
      return
    }
    const moving = flip.step === 1 ? leavingRef.current : topRef.current
    const animation = flipDeck(flip.step, moving, topRef.current)
    if (!animation) {
      setFlip(null)
      return
    }
    animation.onfinish = () => setFlip((current) => (current?.id === flip.id ? null : current))
    return () => animation.cancel()
  }, [flip])

  if (!top) {
    return null
  }
  const behind = [1, 2]
    .map((offset) => drafts[(index + offset) % total])
    .filter((draft, i) => draft && i + 1 < total)

  return (
    <div
      ref={rootRef}
      className="flex flex-col gap-3 px-1.5 pt-1 outline-none"
      onKeyDown={(event) => {
        const step = stackKeyStep(event.nativeEvent)
        if (step !== 0 && total > 1) {
          event.preventDefault()
          go(step)
        }
      }}
    >
      <div
        className="relative"
        style={{ paddingBottom: `${behind.length * 8}px`, perspective: '1200px' }}
      >
        {/* Decorative edges of the next drafts, drawn behind the top card. */}
        {behind.map((draft, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => go(1)}
            className={cn(
              CARD_SURFACE,
              'absolute inset-x-0 bottom-0 h-10 transition-colors hover:border-foreground/25'
            )}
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
          ref={topRef}
          className={cn(
            CARD_SURFACE,
            'relative z-10 flex origin-bottom flex-col gap-1.5 px-3 py-3 shadow-sm backface-hidden'
          )}
        >
          <DraftFace draft={top} task={tasks[top.taskId]} />
        </article>
        {flip?.step === 1 && flip.leaving.id !== top.id ? (
          <article
            key={`leaving-${flip.id}`}
            ref={(element) => {
              leavingRef.current = element
              element?.setAttribute('inert', '')
            }}
            aria-hidden
            className={cn(
              CARD_SURFACE,
              'pointer-events-none absolute inset-x-0 top-0 z-20 flex origin-bottom flex-col gap-1.5 px-3 py-3 shadow-md backface-hidden'
            )}
          >
            <DraftFace draft={flip.leaving} task={tasks[flip.leaving.taskId]} />
          </article>
        ) : null}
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
          {total <= MAX_DOTS ? (
            <div className="flex items-center gap-1">
              {drafts.map((draft, i) => (
                <button
                  key={draft.id}
                  type="button"
                  onClick={() => goTo(i, i > index ? 1 : -1)}
                  aria-current={i === index}
                  aria-label={translate(
                    'auto.components.commentDrafts.stackPosition',
                    '{{value0}} of {{value1}}',
                    { value0: i + 1, value1: total }
                  )}
                  title={commentDraftTitle(draft, tasks[draft.taskId])}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    i === index ? 'w-4 bg-foreground/70' : 'w-1.5 bg-foreground/20 hover:opacity-45'
                  )}
                />
              ))}
            </div>
          ) : (
            <span className="text-xs text-chat-ink-tertiary tabular-nums">
              {translate(
                'auto.components.commentDrafts.stackPosition',
                '{{value0}} of {{value1}}',
                {
                  value0: index + 1,
                  value1: total
                }
              )}
            </span>
          )}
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
