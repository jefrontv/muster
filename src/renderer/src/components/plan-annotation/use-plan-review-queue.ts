// Every pending plan review this window knows of, plus the lanes the host assigned them.
//
// Reviews queue per lane rather than collide: two agents can ask at once, and replacing the open one
// would silently discard a review someone had already started writing.
//
// Module state, not component state: the popup host, plan review tabs and Pages frames all read it,
// and only the host (mounted once in App) subscribes to IPC.

import { useEffect, useSyncExternalStore } from 'react'
import type {
  PlanAnnotationRequest,
  PlanReviewPlacementKind
} from '../../../../shared/plan-annotation-types'
import type { PlanReviewLanes } from './plan-review-lanes'

/** One review as its lane placed it; `held` reviews wait behind their lane's front. */
export type PlanReviewView = {
  review: PlanAnnotationRequest
  lane: string
  placement: PlanReviewPlacementKind
  worktreeId: string | null
  /** Reviews behind the front of this review's lane. */
  waiting: number
}

type QueueState = {
  /** Sorted by openedAt. */
  pending: PlanAnnotationRequest[]
  /** The host's last lane result; null until it publishes one. */
  lanes: PlanReviewLanes | null
  /** The lane result reconciled with `pending`, by requestId. */
  views: Map<string, PlanReviewView>
  fronts: PlanReviewView[]
}

const EMPTY: QueueState = { pending: [], lanes: null, views: new Map(), fronts: [] }

let state: QueueState = EMPTY
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function sortByOpenedAt(pending: PlanAnnotationRequest[]): PlanAnnotationRequest[] {
  return pending
    .map((request, index) => ({ request, index }))
    .sort(
      (a, b) =>
        (a.request.openedAt ?? Number.POSITIVE_INFINITY) -
          (b.request.openedAt ?? Number.POSITIVE_INFINITY) || a.index - b.index
    )
    .map(({ request }) => request)
}

function sameView(a: PlanReviewView | undefined, b: PlanReviewView): boolean {
  return (
    a !== undefined &&
    a.review === b.review &&
    a.lane === b.lane &&
    a.placement === b.placement &&
    a.worktreeId === b.worktreeId &&
    a.waiting === b.waiting
  )
}

/**
 * Lane result as of the current pending list: a settled review drops out at once and a resent one
 * shows its new content, without waiting for the host to reassign. Unchanged views keep identity.
 */
function reconcile(
  pending: PlanAnnotationRequest[],
  lanes: PlanReviewLanes | null,
  previous: Map<string, PlanReviewView>
): Pick<QueueState, 'views' | 'fronts'> {
  if (!lanes) {
    return { views: new Map(), fronts: [] }
  }
  const byId = new Map(pending.map((request) => [request.requestId, request]))
  const entries: {
    request: PlanAnnotationRequest
    lane: string
    placement: PlanReviewPlacementKind
    worktreeId: string | null
  }[] = [
    ...lanes.fronts,
    ...lanes.held.map((h) => ({ ...h, placement: 'held' as const, worktreeId: null }))
  ].filter((entry) => byId.has(entry.request.requestId))
  const laneSize = new Map<string, number>()
  for (const entry of entries) {
    laneSize.set(entry.lane, (laneSize.get(entry.lane) ?? 0) + 1)
  }
  const views = new Map<string, PlanReviewView>()
  const fronts: PlanReviewView[] = []
  for (const entry of entries) {
    const id = entry.request.requestId
    const next: PlanReviewView = {
      review: byId.get(id)!,
      lane: entry.lane,
      placement: entry.placement,
      worktreeId: entry.worktreeId,
      waiting: (laneSize.get(entry.lane) ?? 1) - 1
    }
    const view = sameView(previous.get(id), next) ? previous.get(id)! : next
    views.set(id, view)
    if (view.placement !== 'held') {
      fronts.push(view)
    }
  }
  return { views, fronts }
}

function commit(pending: PlanAnnotationRequest[], lanes: PlanReviewLanes | null): void {
  state = { pending, lanes, ...reconcile(pending, lanes, state.views) }
  for (const listener of listeners) {
    listener()
  }
}

/** Adds a review, or replaces it in place when main resends it (e.g. moved to Pages). */
export function receivePlanReview(request: PlanAnnotationRequest): void {
  const known = state.pending.some((entry) => entry.requestId === request.requestId)
  const pending = known
    ? state.pending.map((entry) => (entry.requestId === request.requestId ? request : entry))
    : [...state.pending, request]
  commit(sortByOpenedAt(pending), state.lanes)
}

/** Adds reviews from main's pending list that this window has not seen yet. */
export function mergePendingPlanReviews(listed: readonly PlanAnnotationRequest[]): void {
  const known = new Set(state.pending.map((entry) => entry.requestId))
  const fresh = listed.filter((entry) => !known.has(entry.requestId))
  if (fresh.length > 0) {
    commit(sortByOpenedAt([...state.pending, ...fresh]), state.lanes)
  }
}

export function popPlanReview(requestId: string): void {
  commit(
    state.pending.filter((entry) => entry.requestId !== requestId),
    state.lanes
  )
}

/** Called by the lanes host after each assignment, so every consumer reads the same lanes. */
export function setPlanReviewLanes(lanes: PlanReviewLanes): void {
  commit(state.pending, lanes)
}

export function pendingPlanReviews(): readonly PlanAnnotationRequest[] {
  return state.pending
}

export function planReviewView(requestId: string): PlanReviewView | null {
  return state.views.get(requestId) ?? null
}

/** Whether this review is still its lane's front, e.g. before acting on a stale toast. */
export function isPlanReviewFront(requestId: string): boolean {
  const view = state.views.get(requestId)
  return view !== undefined && view.placement !== 'held'
}

export function usePendingPlanReviews(): PlanAnnotationRequest[] {
  return useSyncExternalStore(subscribe, () => state.pending)
}

export function usePlanReviewFronts(): PlanReviewView[] {
  return useSyncExternalStore(subscribe, () => state.fronts)
}

export function usePlanReviewById(requestId: string | null | undefined): PlanReviewView | null {
  return useSyncExternalStore(subscribe, () =>
    requestId ? (state.views.get(requestId) ?? null) : null
  )
}

/** The front shown on this Pages page, if any. */
export function usePlanReviewForPage(
  scopeKey: string,
  pageId: string | null
): PlanReviewView | null {
  return useSyncExternalStore(
    subscribe,
    () =>
      state.fronts.find(
        (front) =>
          front.placement === 'page' &&
          front.review.page?.scopeKey === scopeKey &&
          front.review.page.pageId === pageId
      ) ?? null
  )
}

/** The tab or page front placed in this worktree, if any. */
export function usePlanReviewInWorktree(worktreeId: string): PlanReviewView | null {
  return useSyncExternalStore(
    subscribe,
    () => state.fronts.find((front) => front.worktreeId === worktreeId) ?? null
  )
}

export function usePopupPlanReview(): PlanReviewView | null {
  return useSyncExternalStore(
    subscribe,
    () => state.fronts.find((front) => front.placement === 'dialog') ?? null
  )
}

function legacyFront(): PlanReviewView | null {
  return state.fronts.find((front) => front.placement === 'dialog') ?? state.fronts[0] ?? null
}

// Temporary shim for consumers not yet lane-aware; unit 4 removes it.
export function usePlanReviewFront(): { current: PlanAnnotationRequest | null; waiting: number } {
  const current = useSyncExternalStore(subscribe, () =>
    state.lanes ? (legacyFront()?.review ?? null) : (state.pending[0] ?? null)
  )
  const waiting = useSyncExternalStore(subscribe, () =>
    state.lanes ? (legacyFront()?.waiting ?? 0) : Math.max(0, state.pending.length - 1)
  )
  return { current, waiting }
}

/** Subscribes this window to main's pending reviews. Mount once. */
export function usePlanReviewQueueSubscription(): void {
  useEffect(() => window.api.planAnnotation.onRequest(receivePlanReview), [])

  // Why: a review can settle without this window answering it — a timeout, or another window
  // submitting first. Left in the queue it shows a review that looks live but answers nothing.
  useEffect(() => window.api.planAnnotation.onResolved((requestId) => popPlanReview(requestId)), [])

  // Why: a review can be opened before this window existed, and without this the agent waits out
  // the whole timeout for a review nobody ever saw.
  useEffect(() => {
    void window.api.planAnnotation
      .listPending()
      .then(mergePendingPlanReviews)
      .catch(() => undefined)
  }, [])
}

/** Test seam: resets module state between tests. */
export function resetPlanReviewQueueForTests(): void {
  state = EMPTY
}
