// One review's clock: what windows reported about it and which timer that implies.
import type { PlanAnnotationPlacementReport } from '../../shared/plan-annotation-types'

/**
 * Long enough for a real plan review, short of holding an agent forever.
 *
 * Why a ceiling at all: a review left open would pin the calling agent AND everything queued behind
 * it in its lane, so the failure mode of no timeout is worse than a premature dismissal.
 */
export const PLAN_ANNOTATION_TIMEOUT_MS = 1_800_000

/** sent: broadcast, not yet placed; held: waits behind its lane's front; placed: shown somewhere. */
export type PlanReviewClockState = 'sent' | 'held' | 'placed'

export type PlanReviewClock = {
  state: PlanReviewClockState
  /** Null only while held, so a review waiting behind another does not burn its budget. */
  timer: ReturnType<typeof setTimeout> | null
  /** When a window first placed it; null until then. */
  shownAt: number | null
  /** What a window reported after placing it; null until one has. True sticks. */
  onScreen: boolean | null
  /** Last lane a window reported. */
  lane: string | null
  /** Reviews ahead of it in that lane, as reported. */
  ahead: number | null
  /** The lane front it waits behind; settling that front releases it. */
  heldBehind: string | null
}

export function stopReviewClock(clock: PlanReviewClock): void {
  if (clock.timer) {
    clearTimeout(clock.timer)
  }
  clock.timer = null
}

function rearm(clock: PlanReviewClock, onTimeout: () => void): void {
  stopReviewClock(clock)
  clock.timer = setTimeout(onTimeout, PLAN_ANNOTATION_TIMEOUT_MS)
  clock.timer.unref?.()
}

/**
 * A just-broadcast review. The send timer is the backstop for a review no window ever places, so
 * an agent cannot wait forever on a renderer that never answers.
 */
export function sentReviewClock(onTimeout: () => void): PlanReviewClock {
  const clock: PlanReviewClock = {
    state: 'sent',
    timer: null,
    shownAt: null,
    onScreen: null,
    lane: null,
    ahead: null,
    heldBehind: null
  }
  rearm(clock, onTimeout)
  return clock
}

/** One window's report. Placed in any window wins over held in another. */
export function applyPlacementReport(
  clock: PlanReviewClock,
  report: PlanAnnotationPlacementReport,
  onTimeout: () => void,
  now: number = Date.now()
): void {
  if (report.placement === 'held') {
    if (clock.state === 'placed') {
      return
    }
    if (clock.state === 'sent') {
      stopReviewClock(clock)
      clock.state = 'held'
      clock.shownAt = null
    }
    // Held reviews re-lane freely, so later held reports refresh the position.
    clock.lane = report.lane || null
    clock.ahead = report.ahead
    clock.heldBehind = report.heldBehind ?? null
    return
  }
  clock.onScreen = clock.onScreen === true || report.onScreen
  if (clock.state === 'placed') {
    return
  }
  // A full budget from the moment a window places it, once.
  rearm(clock, onTimeout)
  clock.state = 'placed'
  clock.shownAt = now
  clock.lane = report.lane || null
  clock.ahead = report.ahead
  clock.heldBehind = null
}

/**
 * The front it waited behind settled. Back to sent with a fresh timer, so it still times out if
 * every window has closed; a live window places it moments later and re-arms it.
 */
export function releaseHeldClock(clock: PlanReviewClock, onTimeout: () => void): void {
  if (clock.state !== 'held') {
    return
  }
  clock.state = 'sent'
  clock.heldBehind = null
  clock.ahead = clock.ahead === null ? null : Math.max(0, clock.ahead - 1)
  rearm(clock, onTimeout)
}
