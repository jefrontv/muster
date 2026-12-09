// Human review of an agent's plan, opened by the muster-sites `annotate_plan` tool.
//
// Self-mounted and IPC-driven, like ChatConnectorConfirmDialog: the generic activeModal switchboard
// has no producers outside renderer-originated interaction, and an agent-opened dialog needs to
// appear without one. Reviews queue per lane rather than collide, because two agents (or one, since
// annotate_plan runs off the server's dispatch chain) can ask at once, and a dropped request is a
// review the user did for nothing.
//
// By default each review opens as a tab in its agent's project, so it never lands over someone's
// work and projects review side by side. The full-window popup remains for reviews no open worktree
// matches, and when the user turns tabs off in Settings → Agent capabilities; it shows one at a time.

import type React from 'react'
import { PlanReviewSession } from './PlanReviewSession'
import { usePlanReviewLanesHost } from './use-plan-review-lanes-host'
import {
  popPlanReview,
  usePlanReviewQueueSubscription,
  usePopupPlanReview
} from './use-plan-review-queue'

export function PlanAnnotationDialog(): React.JSX.Element | null {
  usePlanReviewQueueSubscription()
  usePlanReviewLanesHost()
  const popup = usePopupPlanReview()
  if (!popup) {
    return null
  }
  const { review, waiting } = popup
  // Keyed per request so every review starts from its own draft, loaded before the editor mounts.
  return (
    <PlanReviewSession
      key={review.requestId}
      current={review}
      waiting={waiting}
      variant="dialog"
      onSettled={() => popPlanReview(review.requestId)}
    />
  )
}
