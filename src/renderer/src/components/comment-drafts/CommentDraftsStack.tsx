// Drafts as a deck, oldest on top so it works through like a queue: new drafts join the back.
// Wheel, swipe, J/K, arrows or the dots page it.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type React from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
const FRESH_MS = 1800
// Surfaces sit on the sidebar colour so every theme keeps its own palette; borders give the depth.
const CARD_SURFACE = 'rounded-lg border border-border bg-sidebar'
const SHUFFLE_MS = 340
const SETTLE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const STAGGER_MS = 45
const PEEK_GAP = 8

type Shuffle = { id: number; step: 1 | -1; leaving: BotsCommentDraft | null }

function peekPose(slot: number, count: number): Keyframe {
  return {
    transform: `translateY(${slot * PEEK_GAP - count * PEEK_GAP}px) scale(${1 - slot * 0.04})`,
    opacity: Math.max(0, 1 - slot * 0.3)
  }
}

function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Cascading shuffle: forward sends the top card to the back while each card behind steps up one
// slot, staggered; back deals the previous card down onto the pile.
function shuffleDeck(
  step: 1 | -1,
  top: HTMLElement | null,
  leaving: HTMLElement | null,
  peeks: HTMLElement[]
): Animation | null {
  if (!top || reducedMotion()) {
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

export function CommentDraftsStack({
  drafts,
  tasks
}: {
  drafts: BotsCommentDraft[]
  tasks: Record<number, BotsCommentDraftTask>
}): React.JSX.Element | null {
  const ordered = useMemo(() => [...drafts].sort((a, b) => a.queuedAt - b.queuedAt), [drafts])
  const ids = ordered.map((draft) => draft.id)
  const idsKey = ids.join('\n')
  const [currentId, setCurrentId] = useState<string | null>(ids[0] ?? null)
  const [lastIndex, setLastIndex] = useState(0)
  const [shuffle, setShuffle] = useState<Shuffle | null>(null)
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set())
  const [seenKey, setSeenKey] = useState(idsKey)
  const rootRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLElement>(null)
  const leavingRef = useRef<HTMLElement>(null)
  const peekRefs = useRef<(HTMLButtonElement | null)[]>([])
  const index = resolveStackIndex(ids, currentId, lastIndex)
  const total = ordered.length
  const top = ordered[index]

  const startShuffle = (step: 1 | -1, leaving: BotsCommentDraft | null): void =>
    setShuffle((previous) => ({ id: (previous?.id ?? 0) + 1, step, leaving }))

  // Drafts queued or posted from outside the deck: mark arrivals, slide the next one up after a post.
  if (seenKey !== idsKey) {
    const before = seenKey ? seenKey.split('\n') : []
    setSeenKey(idsKey)
    const added = ids.filter((id) => !before.includes(id))
    if (before.length > 0 && added.length > 0) {
      setFresh(new Set(added))
    }
    if (currentId !== null && !ids.includes(currentId)) {
      setCurrentId(ids[index] ?? null)
      if (before.includes(currentId) && total > 0) {
        startShuffle(1, null)
      }
    }
  }

  const goTo = (next: number, step: 1 | -1): void => {
    if (!top || next === index) {
      return
    }
    startShuffle(step, top)
    setLastIndex(next)
    setCurrentId(ids[next] ?? null)
  }
  const go = (step: 1 | -1): void => goTo(stepStackIndex(index, step, total), step)

  useCommentDraftsStackWheel(rootRef, total > 1, go)

  useLayoutEffect(() => {
    if (!shuffle) {
      return
    }
    const peeks = peekRefs.current.filter((peek): peek is HTMLButtonElement => peek !== null)
    const animation = shuffleDeck(shuffle.step, topRef.current, leavingRef.current, peeks)
    if (!animation) {
      setShuffle(null)
      return
    }
    animation.onfinish = () =>
      setShuffle((current) => (current?.id === shuffle.id ? null : current))
    return () => animation.cancel()
  }, [shuffle])

  useLayoutEffect(() => {
    if (fresh.size === 0 || reducedMotion()) {
      return
    }
    const count = peekRefs.current.filter(Boolean).length
    peekRefs.current.forEach((peek, i) => {
      if (peek && fresh.has(peek.dataset.draftId ?? '')) {
        const slot = i + 1
        peek.animate([{ ...peekPose(slot + 1, count), opacity: 0 }, peekPose(slot, count)], {
          duration: SHUFFLE_MS,
          easing: SETTLE
        })
      }
    })
  }, [fresh])

  useEffect(() => {
    if (fresh.size === 0) {
      return
    }
    const timer = setTimeout(() => setFresh(new Set()), FRESH_MS)
    return () => clearTimeout(timer)
  }, [fresh])

  if (!top) {
    return null
  }
  const behind = [1, 2]
    .map((offset) => ordered[(index + offset) % total])
    .filter((draft, i) => draft && i + 1 < total)
  peekRefs.current.length = behind.length

  return (
    <div
      ref={rootRef}
      className="flex min-h-0 flex-1 flex-col outline-none"
      onKeyDown={(event) => {
        const step = stackKeyStep(event.nativeEvent)
        if (step !== 0 && total > 1) {
          event.preventDefault()
          go(step)
        }
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col px-1.5 pt-1 pb-2">
        <div
          className="relative flex min-h-0 flex-col"
          style={{ paddingBottom: `${behind.length * PEEK_GAP}px` }}
        >
          {/* Decorative edges of the next drafts, drawn behind the top card. */}
          {behind.map((draft, i) => (
            <button
              key={i}
              ref={(element) => {
                peekRefs.current[i] = element
              }}
              data-draft-id={draft.id}
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => go(1)}
              className={cn(
                CARD_SURFACE,
                'absolute inset-x-0 bottom-0 h-10 transition-colors hover:border-foreground/25'
              )}
              style={{ ...(peekPose(i + 1, behind.length) as React.CSSProperties), zIndex: 2 - i }}
              title={commentDraftTitle(draft, tasks[draft.taskId])}
            />
          ))}
          <article
            key={top.id}
            ref={topRef}
            className={cn(
              CARD_SURFACE,
              'relative z-10 flex min-h-0 flex-col gap-1.5 py-3 shadow-sm'
            )}
          >
            <div className="flex flex-col gap-0.5 px-3">
              <CommentDraftHeading draft={top} task={tasks[top.taskId]} />
            </div>
            <div className="scrollbar-sleek min-h-0 overflow-y-auto px-3">
              <BotsCommentDraftCard draft={top} task={tasks[top.taskId]} bare expanded />
            </div>
          </article>
          {shuffle?.leaving && shuffle.leaving.id !== top.id ? (
            <article
              key={`leaving-${shuffle.id}`}
              ref={(element) => {
                leavingRef.current = element
                element?.setAttribute('inert', '')
              }}
              aria-hidden
              className={cn(
                CARD_SURFACE,
                'pointer-events-none absolute inset-x-0 top-0 z-[5] flex max-h-full flex-col gap-1.5 overflow-hidden px-3 py-3'
              )}
            >
              <div className="flex flex-col gap-0.5">
                <CommentDraftHeading draft={shuffle.leaving} task={tasks[shuffle.leaving.taskId]} />
              </div>
              <BotsCommentDraftCard
                draft={shuffle.leaving}
                task={tasks[shuffle.leaving.taskId]}
                bare
                expanded
              />
            </article>
          ) : null}
        </div>
      </div>
      {total > 1 ? (
        // Pinned to the panel's foot so the controls never move with the draft's height.
        <div className="flex h-10 shrink-0 items-center justify-center gap-2 border-t border-border">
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
              {ordered.map((draft, i) => (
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
                    i === index
                      ? 'w-4 bg-foreground/70'
                      : 'w-1.5 bg-foreground/20 hover:opacity-45',
                    fresh.has(draft.id) && 'animate-pulse bg-foreground/60'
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
