import { afterEach, describe, expect, it } from 'vitest'
import type { PlanAnnotationRequest } from '../../../../shared/plan-annotation-types'
import { assignPlanReviewLanes } from './plan-review-lanes'
import {
  isPlanReviewFront,
  mergePendingPlanReviews,
  pendingPlanReviews,
  planReviewView,
  popPlanReview,
  receivePlanReview,
  resetPlanReviewQueueForTests,
  setPlanReviewLanes
} from './use-plan-review-queue'

const worktrees = [
  { id: 'a::/work/a', path: '/work/a', repoId: 'a' },
  { id: 'b::/work/b', path: '/work/b', repoId: 'b' }
]

function review(
  requestId: string,
  fields: Partial<PlanAnnotationRequest> = {}
): PlanAnnotationRequest {
  return {
    requestId,
    planPath: null,
    title: requestId,
    content: '',
    agent: null,
    project: null,
    round: 1,
    previousContent: null,
    ...fields
  }
}

function publishLanes(): void {
  setPlanReviewLanes(
    assignPlanReviewLanes(pendingPlanReviews(), {
      inTab: true,
      pagesOn: true,
      worktrees,
      sessionReady: true,
      unplaceable: new Set(),
      stickyLanes: new Map()
    })
  )
}

const ids = (): string[] => pendingPlanReviews().map((r) => r.requestId)

afterEach(() => resetPlanReviewQueueForTests())

describe('plan review queue', () => {
  it('reports no front review once the queue is empty, so a stale toast cannot reopen one', () => {
    expect(isPlanReviewFront('settled-review')).toBe(false)
  })

  it('keeps every pending review sorted by openedAt', () => {
    receivePlanReview(review('r2', { openedAt: 2 }))
    receivePlanReview(review('r1', { openedAt: 1 }))
    expect(ids()).toEqual(['r1', 'r2'])
  })

  it('replaces a resent review in place', () => {
    receivePlanReview(review('r1', { cwd: '/work/a', openedAt: 1 }))
    receivePlanReview(review('r2', { cwd: '/work/b', openedAt: 2 }))
    publishLanes()
    const page = { scopeKey: 'repo:a', pageId: 'p1' }
    receivePlanReview(review('r1', { cwd: '/work/a', openedAt: 1, page, title: 'moved' }))
    expect(ids()).toEqual(['r1', 'r2'])
    expect(pendingPlanReviews()[0].title).toBe('moved')
    // The published view shows the new content before the host reassigns.
    expect(planReviewView('r1')?.review.title).toBe('moved')
  })

  it("merges main's pending list without duplicating known reviews", () => {
    const known = review('r2', { openedAt: 2, title: 'local' })
    receivePlanReview(known)
    mergePendingPlanReviews([
      review('r3', { openedAt: 3 }),
      review('r2', { openedAt: 2, title: 'listed' }),
      review('r1', { openedAt: 1 })
    ])
    expect(ids()).toEqual(['r1', 'r2', 'r3'])
    expect(pendingPlanReviews()[1]).toBe(known)
  })

  it('treats the front of each lane as a front, and held reviews as not', () => {
    receivePlanReview(review('a1', { cwd: '/work/a', openedAt: 1 }))
    receivePlanReview(review('b1', { cwd: '/work/b', openedAt: 2 }))
    receivePlanReview(review('a2', { cwd: '/work/a', openedAt: 3 }))
    publishLanes()
    expect(isPlanReviewFront('a1')).toBe(true)
    expect(isPlanReviewFront('b1')).toBe(true)
    expect(isPlanReviewFront('a2')).toBe(false)
    expect(planReviewView('a1')).toMatchObject({ placement: 'tab', waiting: 1, lane: 'project:a' })
    expect(planReviewView('a2')).toMatchObject({ placement: 'held', waiting: 1 })
  })

  it('drops a settled review from the lanes at once', () => {
    receivePlanReview(review('a1', { cwd: '/work/a', openedAt: 1 }))
    receivePlanReview(review('a2', { cwd: '/work/a', openedAt: 2 }))
    publishLanes()
    popPlanReview('a2')
    expect(planReviewView('a2')).toBeNull()
    expect(planReviewView('a1')?.waiting).toBe(0)
    popPlanReview('a1')
    expect(isPlanReviewFront('a1')).toBe(false)
  })
})
