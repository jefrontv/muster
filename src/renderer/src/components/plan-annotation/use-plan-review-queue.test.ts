import { describe, expect, it } from 'vitest'
import { isPlanReviewFront, resetPlanReviewQueueForTests } from './use-plan-review-queue'

describe('plan review queue', () => {
  it('reports no front review once the queue is empty, so a stale toast cannot reopen one', () => {
    resetPlanReviewQueueForTests()
    expect(isPlanReviewFront('settled-review')).toBe(false)
  })
})
