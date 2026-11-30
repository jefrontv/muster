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
// Cascading shuffle: forward sends the top card to the back of the pile while each card behind
// steps up one slot, staggered; back deals the previous card down onto the pile.
const SHUFFLE_MS = 340
const SETTLE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const STAGGER_MS = 45
const PEEK_GAP = 8

function peekPose(slot: number, count: number): Keyframe {
  return {
    transform: `translateY(${slot * PEEK_GAP - count * PEEK_GAP}px) scale(${1 - slot * 0.04})`,
    opacity: Math.max(0, 1 - slot * 0.3)
  }
}

function shuffleDeck(
  step: 1 | -1,
  top: HTMLElement | null,
  leaving: HTMLElement | null,
  peeks: HTMLElement[]
): Animation | null {
  if (!top || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return null
  }
  peeks.forEach((peek, i) => {
    const slot = i + 1
    peek.animate([peekPose(slot + step, peeks.length), peekPose(slot, peeks.length)], {
      duration: SHUFFLE_MS,
      delay: slot * STAGGER_MS,
      easing: SETTLE,
      fill: 'backwards'
    })
  })
  leaving?.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(28px) scale(0.9)', opacity: 0 }
    ],
    { duration: SHUFFLE_MS - 60, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
  )
  const from =
    step === 1
      ? { transform: `translateY(${PEEK_GAP * 2}px) scale(0.96)`, opacity: 0.4 }
      : { transform: 'translateY(-20px) scale(1.02)', opacity: 0 }
  return top.animate([from, { transform: 'none', opacity: 1 }], {
    duration: SHUFFLE_MS,
    easing: SETTLE
  })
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
  const peekRefs = useRef<(HTMLButtonElement | null)[]>([])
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
    const peeks = peekRefs.current.filter((peek): peek is HTMLButtonElement => peek !== null)
    const animation = shuffleDeck(flip.step, topRef.current, leavingRef.current, peeks)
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
      <div className="relative" style={{ paddingBottom: `${behind.length * 8}px` }}>
        {/* Decorative edges of the next drafts, drawn behind the top card. */}
        {behind.map((draft, i) => (
          <button
            key={i}
            ref={(element) => {
              peekRefs.current[i] = element
            }}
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
          className={cn(CARD_SURFACE, 'relative z-10 flex flex-col gap-1.5 px-3 py-3 shadow-sm')}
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
              'pointer-events-none absolute inset-x-0 top-0 z-[5] flex flex-col gap-1.5 px-3 py-3'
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
