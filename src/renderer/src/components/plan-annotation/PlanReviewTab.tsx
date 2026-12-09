// The plan review tab's body: its review while it is a tab front, else a closed state.

import type React from 'react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import type { OpenFile } from '@/store/slices/editor'
import { PlanReviewSession } from './PlanReviewSession'
import { popPlanReview, usePlanReviewById } from './use-plan-review-queue'

export default function PlanReviewTab({ file }: { file: OpenFile }): React.JSX.Element {
  const view = usePlanReviewById(file.planReview?.requestId)
  const closeFile = useAppStore((s) => s.closeFile)

  if (!view || view.placement !== 'tab') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <p>{translate('auto.components.planAnnotation.tab.ended', 'This review has ended.')}</p>
        <Button variant="outline" size="sm" onClick={() => closeFile(file.id)}>
          {translate('auto.components.planAnnotation.tab.close', 'Close tab')}
        </Button>
      </div>
    )
  }

  return (
    <PlanReviewSession
      key={view.review.requestId}
      current={view.review}
      waiting={view.waiting}
      variant="tab"
      onSettled={() => popPlanReview(view.review.requestId)}
    />
  )
}
