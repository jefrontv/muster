// Assigns pending plan reviews to lanes: one per project for tab and Pages placement, one shared
// popup lane. Pure, so the host and tests run the same rules.
import type { PlanAnnotationRequest } from '../../../../shared/plan-annotation-types'
import {
  PLAN_REVIEW_POPUP_LANE,
  planReviewProjectLane
} from '../../../../shared/plan-review-lane-key'
import { planReviewWorktree } from './plan-review-worktree-match'

export type PlanReviewFrontPlacement = 'dialog' | 'tab' | 'page'

export type PlanReviewLaneWorktree = { id: string; path: string; repoId: string }

export type PlanReviewLaneContext = {
  inTab: boolean
  pagesOn: boolean
  worktrees: readonly PlanReviewLaneWorktree[]
  /** Does not change lanes: a tab/page front keeps its lane and the host places it once ready. */
  sessionReady: boolean
  /** Reviews whose tab or page could not be made; they fall back to the popup lane. */
  unplaceable: ReadonlySet<string>
  /** Lanes of reviews already placed, keyed by requestId, so a review being written never moves. */
  stickyLanes: ReadonlyMap<string, string>
}

export type PlanReviewFront = {
  request: PlanAnnotationRequest
  lane: string
  placement: PlanReviewFrontPlacement
  worktreeId: string | null
  /** Reviews behind this one in its lane. */
  waiting: number
}

export type PlanReviewHeld = {
  request: PlanAnnotationRequest
  lane: string
  ahead: number
  heldBehind: string
}

export type PlanReviewLanes = {
  lanes: Map<string, PlanAnnotationRequest[]>
  fronts: PlanReviewFront[]
  held: PlanReviewHeld[]
}

type LaneTarget = { lane: string; placement: PlanReviewFrontPlacement; worktreeId: string | null }

const POPUP: LaneTarget = { lane: PLAN_REVIEW_POPUP_LANE, placement: 'dialog', worktreeId: null }

function laneTarget(request: PlanAnnotationRequest, ctx: PlanReviewLaneContext): LaneTarget {
  const sticky = ctx.stickyLanes.get(request.requestId)
  if (ctx.unplaceable.has(request.requestId) || sticky === PLAN_REVIEW_POPUP_LANE) {
    return POPUP
  }
  const onPage = Boolean(request.page && ctx.pagesOn)
  // A placed review keeps its project even after the setting is turned off.
  if (!sticky && !ctx.inTab && !onPage) {
    return POPUP
  }
  // A sticky project lane only matches among that project's worktrees, so it cannot hop projects.
  const candidates = sticky
    ? ctx.worktrees.filter((w) => planReviewProjectLane(w.repoId) === sticky)
    : ctx.worktrees
  const worktreeId = planReviewWorktree(request, candidates, ctx.pagesOn)
  const worktree = worktreeId ? candidates.find((w) => w.id === worktreeId) : undefined
  if (!worktree) {
    return POPUP
  }
  return {
    lane: planReviewProjectLane(worktree.repoId),
    placement: onPage ? 'page' : 'tab',
    worktreeId: worktree.id
  }
}

function openedAt(request: PlanAnnotationRequest): number {
  return request.openedAt ?? Number.POSITIVE_INFINITY
}

export function assignPlanReviewLanes(
  pending: readonly PlanAnnotationRequest[],
  ctx: PlanReviewLaneContext
): PlanReviewLanes {
  const targets = new Map(pending.map((request) => [request.requestId, laneTarget(request, ctx)]))
  // Placed reviews lead their lane, so a held review re-laned in behind them cannot displace one being written.
  const rank = (request: PlanAnnotationRequest): number =>
    ctx.stickyLanes.has(request.requestId) ? 0 : 1
  const ordered = pending
    .map((request, index) => ({ request, index }))
    .sort(
      (a, b) =>
        rank(a.request) - rank(b.request) ||
        openedAt(a.request) - openedAt(b.request) ||
        a.index - b.index
    )
    .map(({ request }) => request)

  const lanes = new Map<string, PlanAnnotationRequest[]>()
  for (const request of ordered) {
    const lane = targets.get(request.requestId)!.lane
    lanes.set(lane, [...(lanes.get(lane) ?? []), request])
  }

  const fronts: PlanReviewFront[] = []
  const held: PlanReviewHeld[] = []
  for (const [lane, queue] of lanes) {
    const [front, ...rest] = queue
    const target = targets.get(front.requestId)!
    fronts.push({
      request: front,
      lane,
      placement: target.placement,
      worktreeId: target.worktreeId,
      waiting: rest.length
    })
    rest.forEach((request, index) =>
      held.push({ request, lane, ahead: index + 1, heldBehind: front.requestId })
    )
  }
  return { lanes, fronts, held }
}

type PlanReviewFileLike = {
  id: string
  worktreeId: string
  mode: string
  planReview?: { requestId: string }
}

/** Plan-review tabs to close: any not showing a tab front in its own worktree. */
export function stalePlanReviewFileIds(
  openFiles: readonly PlanReviewFileLike[],
  fronts: readonly Pick<PlanReviewFront, 'request' | 'placement' | 'worktreeId'>[]
): string[] {
  const live = new Set(
    fronts
      .filter((front) => front.placement === 'tab' && front.worktreeId)
      .map((front) => `${front.worktreeId}\n${front.request.requestId}`)
  )
  return openFiles
    .filter(
      (file) =>
        file.mode === 'plan-review' &&
        !live.has(`${file.worktreeId}\n${file.planReview?.requestId ?? ''}`)
    )
    .map((file) => file.id)
}
