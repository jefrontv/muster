// Plan reviews queue per lane: one per project for tab and Pages placement, one shared popup lane.

/** Popup reviews share one lane so two modals never collide. */
export const PLAN_REVIEW_POPUP_LANE = 'popup'

export function planReviewProjectLane(repoId: string): string {
  return `project:${repoId}`
}
