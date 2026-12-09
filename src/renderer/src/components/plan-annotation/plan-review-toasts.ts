// The heads-up toast for a review placed in a project tab or page, one per review.
import { createElement } from 'react'
import { toast } from 'sonner'
import { PlanReviewToast } from './PlanReviewToast'
import type { PlanReviewFront } from './plan-review-lanes'
import { focusPlanReviewTab } from './plan-review-tab-focus'
import { isPlanReviewFront, planReviewView } from './use-plan-review-queue'

export function planReviewToastId(requestId: string): string {
  return `plan-review:${requestId}`
}

export function announcePlanReview(front: PlanReviewFront): void {
  const { requestId } = front.request
  toast.custom(
    (id) =>
      createElement(PlanReviewToast, {
        toastId: id,
        request: front.request,
        waiting: front.waiting,
        onReview: () => {
          // Lanes may have moved since the toast showed; follow the review to where it is now.
          const view = planReviewView(requestId)
          if (view?.worktreeId && isPlanReviewFront(requestId)) {
            focusPlanReviewTab(view.worktreeId, view.review)
          } else {
            toast.dismiss(id)
          }
        }
      }),
    { id: planReviewToastId(requestId), duration: 15_000 }
  )
}

export function dismissPlanReviewToast(requestId: string): void {
  toast.dismiss(planReviewToastId(requestId))
}
