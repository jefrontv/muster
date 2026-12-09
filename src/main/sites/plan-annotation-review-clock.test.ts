import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanAnnotationPlacementReport } from '../../shared/plan-annotation-types'
import {
  applyPlacementReport,
  PLAN_ANNOTATION_TIMEOUT_MS,
  releaseHeldClock,
  sentReviewClock,
  stopReviewClock,
  type PlanReviewClock
} from './plan-annotation-review-clock'

const placed: PlanAnnotationPlacementReport = {
  requestId: 'b',
  onScreen: false,
  placement: 'tab',
  lane: 'project:r1',
  ahead: 0
}
const held: PlanAnnotationPlacementReport = {
  requestId: 'b',
  onScreen: false,
  placement: 'held',
  lane: 'project:r1',
  ahead: 2,
  heldBehind: 'a'
}

let expired: number
let clock: PlanReviewClock
const onTimeout = (): void => {
  expired += 1
}

beforeEach(() => {
  vi.useFakeTimers()
  expired = 0
  clock = sentReviewClock(onTimeout)
})

afterEach(() => {
  stopReviewClock(clock)
  vi.useRealTimers()
})

describe('review clock', () => {
  it('times a sent review out even if no window reports', () => {
    expect(clock).toMatchObject({ state: 'sent', shownAt: null, ahead: null })
    vi.advanceTimersByTime(PLAN_ANNOTATION_TIMEOUT_MS)
    expect(expired).toBe(1)
  })

  it('gives a placed review a full budget from placement, once', () => {
    vi.advanceTimersByTime(PLAN_ANNOTATION_TIMEOUT_MS - 1_000)
    applyPlacementReport(clock, placed, onTimeout, 42)
    expect(clock).toMatchObject({ state: 'placed', shownAt: 42, lane: 'project:r1', ahead: 0 })
    vi.advanceTimersByTime(PLAN_ANNOTATION_TIMEOUT_MS - 1_000)
    // A second window's placed report must not extend it again.
    applyPlacementReport(clock, { ...placed, onScreen: true }, onTimeout, 99)
    expect(clock).toMatchObject({ shownAt: 42, onScreen: true })
    vi.advanceTimersByTime(1_000)
    expect(expired).toBe(1)
  })

  it('keeps onScreen true once any window saw it', () => {
    applyPlacementReport(clock, { ...placed, onScreen: true }, onTimeout)
    applyPlacementReport(clock, placed, onTimeout)
    expect(clock.onScreen).toBe(true)
  })

  it('pauses a held review and records its place in the lane', () => {
    applyPlacementReport(clock, held, onTimeout)
    expect(clock).toMatchObject({ state: 'held', timer: null, ahead: 2, heldBehind: 'a' })
    vi.advanceTimersByTime(PLAN_ANNOTATION_TIMEOUT_MS * 3)
    expect(expired).toBe(0)
    applyPlacementReport(clock, { ...held, lane: 'popup', ahead: 1, heldBehind: 'c' }, onTimeout)
    expect(clock).toMatchObject({ state: 'held', lane: 'popup', ahead: 1, heldBehind: 'c' })
  })

  it('ignores held once placed, so placed in any window wins', () => {
    applyPlacementReport(clock, placed, onTimeout, 42)
    applyPlacementReport(clock, held, onTimeout)
    expect(clock).toMatchObject({ state: 'placed', ahead: 0, heldBehind: null })
    vi.advanceTimersByTime(PLAN_ANNOTATION_TIMEOUT_MS)
    expect(expired).toBe(1)
  })

  it('sends a released review again with a fresh timer', () => {
    applyPlacementReport(clock, held, onTimeout)
    releaseHeldClock(clock, onTimeout)
    expect(clock).toMatchObject({ state: 'sent', heldBehind: null, ahead: 1 })
    vi.advanceTimersByTime(PLAN_ANNOTATION_TIMEOUT_MS)
    expect(expired).toBe(1)
  })

  it('releases only a held review', () => {
    applyPlacementReport(clock, placed, onTimeout)
    releaseHeldClock(clock, onTimeout)
    expect(clock.state).toBe('placed')
  })
})
