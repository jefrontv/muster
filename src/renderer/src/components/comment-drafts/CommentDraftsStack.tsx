// Drafts as a deck, oldest in front so it works through like a queue: new drafts join the back.
// The wheel, J/K, arrows and dots page it; motion is CSS transitions on transform/opacity only.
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
import { deckCardPose, FAN_GAP, PEEK_COUNT, REST_GAP } from './comment-drafts-deck-motion'
import { stackKeyStep } from './comment-drafts-stack'
import { useCommentDraftsStackWheel } from './use-comment-drafts-stack-wheel'

const MAX_DOTS = 12
const FRESH_MS = 1800
// Surfaces sit on the sidebar colour so every theme keeps its own palette; borders give the depth.
const CARD_SURFACE = 'rounded-lg border border-border bg-sidebar'

/** Places a card; a newly mounted one jumps straight to its pose instead of sliding in from the top. */
function placeCard(
  element: HTMLElement,
  pose: ReturnType<typeof deckCardPose>,
  label: number
): void {
  const fresh = element.dataset.posed !== 'true'
  if (fresh) {
    element.style.transition = 'none'
  }
  element.style.transform = pose.transform
  element.style.opacity = String(pose.opacity)
  element.style.zIndex = String(pose.zIndex)
  element.style.setProperty('--deck-cover', String(pose.cover))
  element.style.setProperty('--deck-label', String(label))
  if (fresh) {
    element.dataset.posed = 'true'
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        element.style.transition = ''
      })
    )
  }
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
  const total = ordered.length
  const [focus, setFocus] = useState(0)
  const [focusId, setFocusId] = useState<string | null>(ids[0] ?? null)
  const [seenKey, setSeenKey] = useState(idsKey)
  const [hovered, setHovered] = useState<string | null>(null)
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set())
  const rootRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef(new Map<string, HTMLElement>())
  const heights = useRef(new Map<string, number>())
  const gap = hovered === null ? REST_GAP : FAN_GAP

  // Drafts queued or posted from outside the deck: keep the shown draft, or the next one slides up.
  if (seenKey !== idsKey) {
    const before = seenKey ? seenKey.split('\n') : []
    setSeenKey(idsKey)
    const added = ids.filter((id) => !before.includes(id))
    if (before.length > 0 && added.length > 0) {
      setFresh(new Set(added))
    }
    const kept = focusId === null ? -1 : ids.indexOf(focusId)
    const next = kept >= 0 ? kept : Math.min(focus, Math.max(0, total - 1))
    setFocus(next)
    setFocusId(ids[next] ?? null)
  }

  const applyPoses = (): void => {
    const frontHeight = heights.current.get(ids[focus] ?? '') ?? 0
    for (const [id, element] of cardRefs.current) {
      const index = ids.indexOf(id)
      if (index >= 0) {
        const pose = deckCardPose(
          index - focus,
          gap,
          frontHeight,
          heights.current.get(id) ?? frontHeight
        )
        placeCard(element, pose, hovered !== null && index > focus ? 1 : 0)
      }
    }
  }
  const applyRef = useRef(applyPoses)
  useLayoutEffect(() => {
    applyRef.current = applyPoses
    for (const [id, element] of cardRefs.current) {
      heights.current.set(id, element.offsetHeight)
    }
    applyPoses()
  })

  // Bodies that grow (images loading, an edit) re-align the pile under the front card.
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.draftId
        if (id) {
          heights.current.set(id, (entry.target as HTMLElement).offsetHeight)
        }
      }
      applyRef.current()
    })
    for (const element of cardRefs.current.values()) {
      observer.observe(element)
    }
    return () => observer.disconnect()
  }, [focus, idsKey])

  useEffect(() => {
    if (fresh.size === 0) {
      return
    }
    const timer = setTimeout(() => setFresh(new Set()), FRESH_MS)
    return () => clearTimeout(timer)
  }, [fresh])

  const moveTo = (target: number): void => {
    const next = Math.min(Math.max(0, target), total - 1)
    if (next !== focus) {
      setFocus(next)
      setFocusId(ids[next] ?? null)
    }
  }
  useCommentDraftsStackWheel(rootRef, total > 1, (step) => moveTo(focus + step))

  if (total === 0) {
    return null
  }
  const first = Math.max(0, focus - 1)
  const mounted = ordered.slice(first, Math.min(total, focus + PEEK_COUNT + 2))

  return (
    <div
      ref={rootRef}
      className="flex min-h-0 flex-1 flex-col outline-none"
      onKeyDown={(event) => {
        const step = stackKeyStep(event.nativeEvent)
        if (step !== 0 && total > 1) {
          event.preventDefault()
          moveTo(focus + step)
        }
      }}
    >
      {/* Clipped so taller pile cards never show above the front card. */}
      <div className="relative mb-2 min-h-0 flex-1 overflow-hidden">
        {mounted.map((draft, offset) => {
          const index = first + offset
          const title = commentDraftTitle(draft, tasks[draft.taskId])
          const inPile = index > focus
          return (
            <article
              key={draft.id}
              data-draft-id={draft.id}
              ref={(element) => {
                if (element) {
                  cardRefs.current.set(draft.id, element)
                } else {
                  cardRefs.current.delete(draft.id)
                  heights.current.delete(draft.id)
                }
              }}
              onMouseEnter={inPile ? () => setHovered(draft.id) : undefined}
              onMouseLeave={inPile ? () => setHovered(null) : undefined}
              className={cn(
                CARD_SURFACE,
                // max-h leaves room for the fanned pile: PEEK_COUNT * FAN_GAP.
                'absolute inset-x-1.5 top-1 flex max-h-[calc(100%-70px)] origin-bottom flex-col overflow-hidden shadow-sm transition-[transform,opacity,border-color] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform',
                inPile && hovered === draft.id && 'border-foreground/30',
                // Dealt-away and hidden cards stay mounted at opacity 0; they must not catch clicks.
                (index < focus || index > focus + PEEK_COUNT) && 'pointer-events-none'
              )}
            >
              <div
                ref={(element) => {
                  element?.toggleAttribute('inert', index !== focus)
                }}
                className="flex min-h-0 flex-col gap-1.5 py-3"
              >
                <div className="flex flex-col gap-0.5 px-3">
                  <CommentDraftHeading draft={draft} task={tasks[draft.taskId]} />
                </div>
                {index >= focus - 1 && index <= focus + 1 ? (
                  <div data-deck-scroll className="scrollbar-sleek min-h-0 overflow-y-auto px-3">
                    <BotsCommentDraftCard draft={draft} task={tasks[draft.taskId]} bare expanded />
                  </div>
                ) : null}
              </div>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 z-10 bg-sidebar transition-opacity duration-300"
                style={{ opacity: 'var(--deck-cover, 0)' }}
              />
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-3 bottom-1.5 z-20 truncate text-[11px] text-chat-ink-tertiary transition-opacity duration-200"
                style={{ opacity: 'var(--deck-label, 0)' }}
              >
                {title}
              </span>
              {inPile ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={title}
                  className="absolute inset-0 z-30 cursor-pointer outline-none"
                  onClick={() => moveTo(index)}
                />
              ) : null}
            </article>
          )
        })}
      </div>
      {total > 1 ? (
        // Pinned to the panel's foot so the controls never move with the draft's height.
        <div className="flex h-10 shrink-0 items-center justify-center gap-2 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={focus === 0}
            onClick={() => moveTo(focus - 1)}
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
                  onClick={() => moveTo(i)}
                  aria-current={i === focus}
                  aria-label={translate(
                    'auto.components.commentDrafts.stackPosition',
                    '{{value0}} of {{value1}}',
                    { value0: i + 1, value1: total }
                  )}
                  title={commentDraftTitle(draft, tasks[draft.taskId])}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    i === focus
                      ? 'w-4 bg-foreground/70'
                      : 'w-1.5 bg-foreground/20 hover:opacity-45',
                    fresh.has(draft.id) && 'animate-pulse bg-foreground/60'
                  )}
                />
              ))}
            </div>
          ) : (
            <span className="min-w-14 text-center text-xs text-chat-ink-tertiary tabular-nums">
              {translate(
                'auto.components.commentDrafts.stackPosition',
                '{{value0}} of {{value1}}',
                {
                  value0: focus + 1,
                  value1: total
                }
              )}
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={focus === total - 1}
            onClick={() => moveTo(focus + 1)}
            aria-label={translate('auto.components.commentDrafts.stackNext', 'Next draft')}
          >
            <ChevronRight />
          </Button>
        </div>
      ) : null}
    </div>
  )
}
