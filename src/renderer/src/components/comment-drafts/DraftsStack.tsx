// Drafts as a deck, oldest in front so it works through like a queue: new drafts join the back.
// The wheel, J/K, arrows and dots page it; motion is CSS transitions on transform/opacity only.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type React from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { deckCardPose, FAN_GAP, PEEK_COUNT, REST_GAP } from './comment-drafts-deck-motion'
import { stackKeyStep } from './comment-drafts-stack'
import { useCommentDraftsStackWheel } from './use-comment-drafts-stack-wheel'
import {
  consumeCommentDraftFocus,
  useCommentDraftFocusRequest
} from './comment-draft-focus-request'

const MAX_DOTS = 12
const FRESH_MS = 1800
// Surfaces sit on the sidebar colour so every theme keeps its own palette; borders give the depth.
const CARD_SURFACE = 'rounded-lg border border-border bg-sidebar'
// Matches the card transition, so cards only resize once the deck has stopped moving.
const SETTLE_MS = 430
// Matches the height transition; scrollbars stay hidden until a resize has finished.
const RESIZE_MS = 450
// py-3 + gap-1.5 + border, around the heading and body.
const CARD_CHROME_PX = 32
// Room under the front card for the fanned pile (PEEK_COUNT * FAN_GAP) plus the top inset.
const PILE_ROOM_PX = PEEK_COUNT * FAN_GAP + 4

function naturalCardHeight(card: HTMLElement): number {
  const head = card.querySelector<HTMLElement>('[data-deck-head]')
  // The body's content, not its scroll box: the box stretches to whatever height the card has now.
  const body = card.querySelector<HTMLElement>('[data-deck-scroll] > *')
  return CARD_CHROME_PX + (head?.offsetHeight ?? 0) + (body?.offsetHeight ?? 0)
}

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

export function DraftsStack<D extends { id: string; queuedAt: number }>({
  drafts,
  titleOf,
  heading,
  card
}: {
  drafts: D[]
  /** One line naming the draft, for the deck's dots. */
  titleOf: (draft: D) => string
  heading: (draft: D) => React.ReactNode
  /** The expanded card, with its actions pinned. */
  card: (draft: D) => React.ReactNode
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
  const deckRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef(new Map<string, HTMLElement>())
  // Every card shares one height: frozen while the deck moves, fitted to the front card once settled.
  const deckHeight = useRef<number | null>(null)
  const moving = useRef(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // data-still on the deck lets card bodies show a scrollbar; it is off while cards move or resize.
  const lockScroll = (locked: boolean): void => {
    clearTimeout(unlockTimer.current)
    deckRef.current?.toggleAttribute('data-still', !locked)
  }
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
    const height = deckHeight.current
    for (const [id, element] of cardRefs.current) {
      const index = ids.indexOf(id)
      if (index >= 0) {
        if (height !== null) {
          element.style.height = `${height}px`
        }
        placeCard(
          element,
          deckCardPose(index - focus, gap),
          hovered !== null && index > focus ? 1 : 0
        )
      }
    }
  }
  const fitToFront = (): void => {
    const front = cardRefs.current.get(ids[focus] ?? '')
    const room = deckRef.current?.clientHeight ?? 0
    if (!front || room === 0) {
      return
    }
    const next = Math.min(naturalCardHeight(front), Math.max(120, room - PILE_ROOM_PX))
    const resized = deckHeight.current !== null && Math.abs(next - deckHeight.current) > 1
    deckHeight.current = next
    applyPoses()
    if (!resized) {
      lockScroll(moving.current)
      return
    }
    lockScroll(true)
    unlockTimer.current = setTimeout(() => {
      if (!moving.current) {
        lockScroll(false)
      }
    }, RESIZE_MS)
  }
  const fitRef = useRef(fitToFront)
  useLayoutEffect(() => {
    fitRef.current = fitToFront
    if (deckHeight.current === null) {
      fitToFront()
    }
    applyPoses()
  })

  // Content that grows or shrinks (images loading, an edit, the panel resizing) refits once settled.
  const frontId = ids[focus] ?? ''
  useEffect(() => {
    const front = cardRefs.current.get(frontId)
    const observer = new ResizeObserver(() => {
      if (!moving.current) {
        fitRef.current()
      }
    })
    for (const element of [
      deckRef.current,
      front?.querySelector('[data-deck-head]'),
      front?.querySelector('[data-deck-scroll] > *')
    ]) {
      if (element) {
        observer.observe(element)
      }
    }
    return () => observer.disconnect()
  }, [frontId])

  useEffect(
    () => () => {
      clearTimeout(settleTimer.current)
      clearTimeout(unlockTimer.current)
    },
    []
  )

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
      moving.current = true
      lockScroll(true)
      setFocus(next)
      setFocusId(ids[next] ?? null)
      clearTimeout(settleTimer.current)
      settleTimer.current = setTimeout(() => {
        moving.current = false
        fitRef.current()
      }, SETTLE_MS)
    }
  }
  useCommentDraftsStackWheel(rootRef, total > 1, (step) => moveTo(focus + step))

  const moveToRef = useRef(moveTo)
  useLayoutEffect(() => {
    moveToRef.current = moveTo
  })
  const focusRequest = useCommentDraftFocusRequest()
  const wantedIndex = focusRequest ? ids.indexOf(focusRequest.id) : -1
  useEffect(() => {
    if (!focusRequest || wantedIndex < 0) {
      return
    }
    consumeCommentDraftFocus(focusRequest.id)
    moveToRef.current(wantedIndex)
    rootRef.current?.focus({ preventScroll: true })
  }, [focusRequest, wantedIndex])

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
      <div ref={deckRef} className="group/deck relative mb-2 min-h-0 flex-1 overflow-hidden">
        {mounted.map((draft, offset) => {
          const index = first + offset
          const title = titleOf(draft)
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
                }
              }}
              onMouseEnter={inPile ? () => setHovered(draft.id) : undefined}
              onMouseLeave={inPile ? () => setHovered(null) : undefined}
              className={cn(
                CARD_SURFACE,
                'absolute inset-x-1.5 top-1 flex origin-bottom flex-col overflow-hidden shadow-sm transition-[transform,opacity,border-color,height] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform',
                inPile && hovered === draft.id && 'border-foreground/30',
                // Dealt-away and hidden cards stay mounted at opacity 0; they must not catch clicks.
                (index < focus || index > focus + PEEK_COUNT) && 'pointer-events-none'
              )}
            >
              <div
                ref={(element) => {
                  element?.toggleAttribute('inert', index !== focus)
                }}
                className="flex min-h-0 flex-1 flex-col gap-1.5 py-3"
              >
                <div data-deck-head className="flex flex-col gap-0.5 px-3">
                  {heading(draft)}
                </div>
                {index >= focus - 1 && index <= focus + 1 ? (
                  <div
                    data-deck-scroll
                    className="scrollbar-sleek min-h-0 flex-1 overflow-y-hidden px-3 group-data-[still]/deck:overflow-y-auto"
                  >
                    {card(draft)}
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
                  title={titleOf(draft)}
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
