// What this window tells main about each pending review: where it placed it, or what it waits behind.
import type { PlanAnnotationPlacementReport } from '../../../../shared/plan-annotation-types'
import type { PlanReviewLanes } from './plan-review-lanes'
import { planReviewOnScreen } from './plan-review-visibility'

export type PlanReviewReportContext = {
  /** Tab and page fronts are only placed once the session restore has settled the tab list. */
  sessionReady: boolean
  /** Fronts whose tab could not be made; they are reported once they reach the popup lane. */
  unplaceable: ReadonlySet<string>
  activeView: string
  activeWorktreeId: string | null
  windowFocused: boolean
}

export function planReviewPlacementReports(
  lanes: Pick<PlanReviewLanes, 'fronts' | 'held'>,
  ctx: PlanReviewReportContext
): PlanAnnotationPlacementReport[] {
  const reports: PlanAnnotationPlacementReport[] = []
  for (const front of lanes.fronts) {
    const { requestId } = front.request
    const dialog = front.placement === 'dialog'
    if (ctx.unplaceable.has(requestId) && !dialog) {
      continue
    }
    if (!dialog && !ctx.sessionReady) {
      continue
    }
    reports.push({
      requestId,
      placement: front.placement,
      onScreen: planReviewOnScreen({
        dialog,
        worktreeId: front.worktreeId,
        activeView: ctx.activeView,
        activeWorktreeId: ctx.activeWorktreeId,
        windowFocused: ctx.windowFocused
      }),
      lane: front.lane,
      ahead: 0
    })
  }
  for (const held of lanes.held) {
    reports.push({
      requestId: held.request.requestId,
      placement: 'held',
      onScreen: false,
      lane: held.lane,
      ahead: held.ahead,
      heldBehind: held.heldBehind
    })
  }
  return reports
}

/** Dedupe key: a review is re-reported only when something main reads has changed. */
export function placementReportKey(report: PlanAnnotationPlacementReport): string {
  return [
    report.placement,
    report.onScreen,
    report.lane,
    report.ahead,
    report.heldBehind ?? ''
  ].join('\n')
}
