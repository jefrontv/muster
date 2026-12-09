// Opens and focuses plan reviews in their project's tab or Pages page.
import { useAppStore } from '@/store'
import { activateAndRevealWorktree } from '@/lib/worktree-activation'
import type { PlanAnnotationRequest } from '../../../../shared/plan-annotation-types'
import { buildProjectPagesTabId } from '../project-pages/project-pages-tab'
import { worktreeShowsPlanReview } from './plan-review-visibility'

function pagesEnabled(): boolean {
  return useAppStore.getState().settings?.experimentalProjectPages === true
}

export function focusPlanReviewTab(worktreeId: string, request: PlanAnnotationRequest): void {
  const state = useAppStore.getState()
  state.setActiveView('terminal')
  activateAndRevealWorktree(worktreeId)
  if (request.page && pagesEnabled()) {
    state.openProjectPagesReview(worktreeId, request.page.scopeKey, request.page.pageId, {
      focus: true
    })
    return
  }
  state.openPlanReviewTab(worktreeId, request, { focus: true })
}

/** Opens the review in its worktree without focus; false when no review tab came of it. */
export function placeInWorktree(
  worktreeId: string,
  request: PlanAnnotationRequest,
  page: boolean
): boolean {
  const state = useAppStore.getState()
  if (page && request.page) {
    state.openProjectPagesReview(worktreeId, request.page.scopeKey, request.page.pageId)
  } else {
    state.openPlanReviewTab(worktreeId, request)
  }
  return worktreeShowsPlanReview(useAppStore.getState().unifiedTabsByWorktree, worktreeId)
}

/** Clears the review dot from Pages tabs outside the worktrees holding a page front. */
export function clearStalePageReviews(keepWorktreeIds: ReadonlySet<string>): void {
  const state = useAppStore.getState()
  for (const [worktreeId, tabs] of Object.entries(state.unifiedTabsByWorktree ?? {})) {
    for (const tab of tabs) {
      const stale =
        tab.contentType === 'project-pages' &&
        tab.attention === 'review' &&
        (!keepWorktreeIds.has(worktreeId) || tab.entityId !== buildProjectPagesTabId(worktreeId))
      if (stale) {
        state.setTabAttention(tab.id, null)
      }
    }
  }
}
