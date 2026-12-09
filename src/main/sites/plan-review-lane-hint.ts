// Main's open-time guess at a review's lane, before any window has reported where it put it.
import type { PlanAnnotationOpenInput } from '../../shared/plan-annotation-types'
import { PLAN_REVIEW_POPUP_LANE, planReviewProjectLane } from '../../shared/plan-review-lane-key'
import type { GlobalSettings } from '../../shared/types'
import { callerRepo, type PagesToolRepo } from '../project-pages/project-pages-tool-target'

const REPO_SCOPE_PREFIX = 'repo:'

export type PlanReviewLaneHintDeps = {
  repos: () => readonly PagesToolRepo[]
  settings: () =>
    | Pick<GlobalSettings, 'planReviewInProjectTab' | 'experimentalProjectPages'>
    | null
    | undefined
}

function repoHolding(repos: readonly PagesToolRepo[], path: string | null | undefined) {
  if (!path) {
    return null
  }
  return callerRepo(repos, { cwd: path, agent: '', worktreeId: null, terminalHandle: null })
}

/**
 * Estimate only: the renderer assigns the real lane from its worktree match, which also finds
 * worktrees outside the repo folder that callerRepo() misses. Same order: cwd, page, plan path.
 */
export function planReviewLaneHint(
  deps: PlanReviewLaneHintDeps,
  input: PlanAnnotationOpenInput
): string {
  const settings = deps.settings()
  const scopeKey = settings?.experimentalProjectPages === true ? input.page?.scopeKey : undefined
  // Popup mode still opens a review that has a page on that page.
  if (settings?.planReviewInProjectTab === false && !scopeKey) {
    return PLAN_REVIEW_POPUP_LANE
  }
  const repos = deps.repos()
  const caller = repoHolding(repos, input.cwd)
  if (caller) {
    return planReviewProjectLane(caller.id)
  }
  if (scopeKey?.startsWith(REPO_SCOPE_PREFIX) && scopeKey.length > REPO_SCOPE_PREFIX.length) {
    return planReviewProjectLane(scopeKey.slice(REPO_SCOPE_PREFIX.length))
  }
  const owner = repoHolding(repos, input.planPath)
  return owner ? planReviewProjectLane(owner.id) : PLAN_REVIEW_POPUP_LANE
}
