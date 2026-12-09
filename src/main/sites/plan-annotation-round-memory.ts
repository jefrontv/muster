// Round memory for plan reviews: which round a plan is on, its last text, and its Pages page.
import type { PlanAnnotationOpenInput, PlanReviewPageRef } from '../../shared/plan-annotation-types'

export type PlanRoundMemo = { round: number; content: string; page: PlanReviewPageRef | null }

/**
 * Keyed by planReviewKey().
 *
 * Why here and not in a transport: the MCP tool and the agent-hooks routes both review plans, and
 * one owner keeps the modal's round counter and "changed since last round" diff identical on
 * either path.
 *
 * Why a limit: this used to live in the MCP process, which died with its agent. The GUI does not,
 * so the memo is bounded and evicts the plan opened longest ago.
 */
const roundsByPlanPath = new Map<string, PlanRoundMemo>()

/** Plenty for any one working session; a bound, not a policy. */
const PLAN_ROUND_MEMORY_LIMIT = 64

/** Same plan, next round: same page, plan file, or inline title from the same agent. */
export function planReviewKey(input: PlanAnnotationOpenInput): string {
  if (input.page) {
    return `page:${input.page.scopeKey}:${input.page.pageId}`
  }
  return input.planPath ?? `inline:${input.agent ?? ''}:${input.title}`
}

export function recallPlanRound(key: string): PlanRoundMemo | undefined {
  return roundsByPlanPath.get(key)
}

export function rememberPlanRound(key: string, memo: PlanRoundMemo): void {
  // Re-insert so insertion order stays "least recently opened first".
  roundsByPlanPath.delete(key)
  roundsByPlanPath.set(key, memo)
  while (roundsByPlanPath.size > PLAN_ROUND_MEMORY_LIMIT) {
    const oldest = roundsByPlanPath.keys().next().value
    if (oldest === undefined) {
      break
    }
    roundsByPlanPath.delete(oldest)
  }
}

/** Test-only: forget round history so cases do not leak into each other. */
export function clearPlanRoundsForTests(): void {
  roundsByPlanPath.clear()
}
