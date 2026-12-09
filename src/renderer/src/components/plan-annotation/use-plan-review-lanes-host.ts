// Assigns every pending plan review to a lane, places each lane's front (tab, Pages page or popup)
// and reports per review to main, which runs one timer per placed review.
// Routed reviews never take focus; a toast and the tab's attention dot announce them, and main
// sends an OS notification when a review lands somewhere the user is not looking.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import type { PlanAnnotationRequest } from '../../../../shared/plan-annotation-types'
import { rememberFocusBeforeReview } from './plan-review-focus-return'
import { assignPlanReviewLanes, stalePlanReviewFileIds } from './plan-review-lanes'
import type { PlanReviewFront, PlanReviewLanes } from './plan-review-lanes'
import { planReviewPlacementReports, placementReportKey } from './plan-review-placement-reports'
import { clearStalePageReviews, focusPlanReviewTab, placeInWorktree } from './plan-review-tab-focus'
import { announcePlanReview, dismissPlanReviewToast } from './plan-review-toasts'
import { useWindowFocused } from './plan-review-visibility'
import { setPlanReviewLanes, usePendingPlanReviews } from './use-plan-review-queue'

// Module state so a remount keeps which reviews fell back to the popup and which lanes are settled.
const unplaceable = new Set<string>()
const stickyLanes = new Map<string, string>()

type KeyedById = { keys(): Iterable<string>; delete(id: string): boolean }

function pruneToPending(pending: readonly PlanAnnotationRequest[], keyed: KeyedById): void {
  const live = new Set(pending.map((request) => request.requestId))
  for (const id of keyed.keys()) {
    if (!live.has(id)) {
      keyed.delete(id)
    }
  }
}

/** Same front as last placed: re-placing would only re-run the tab open for nothing. */
function samePlacement(a: PlanReviewFront | undefined, b: PlanReviewFront): boolean {
  return (
    a !== undefined &&
    a.request === b.request &&
    a.placement === b.placement &&
    a.worktreeId === b.worktreeId &&
    a.waiting === b.waiting
  )
}

/** A held review reveals its lane's front, so a notification click still lands in its project. */
function revealPlanReview(lanes: PlanReviewLanes, requestId: string): void {
  const held = lanes.held.find((entry) => entry.request.requestId === requestId)
  const lane = held?.lane
  const front = lanes.fronts.find((entry) =>
    lane ? entry.lane === lane : entry.request.requestId === requestId
  )
  if (front?.worktreeId && front.placement !== 'dialog') {
    focusPlanReviewTab(front.worktreeId, front.request)
  }
}

export function usePlanReviewLanesHost(): void {
  const inTab = useAppStore((s) => s.settings?.planReviewInProjectTab !== false)
  const pagesOn = useAppStore((s) => s.settings?.experimentalProjectPages === true)
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  // Session restore replaces the tab list, so a tab opened before it would vanish after a reload.
  const sessionReady = useAppStore((s) => s.workspaceSessionReady)
  const activeView = useAppStore((s) => s.activeView)
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const windowFocused = useWindowFocused()
  const pending = usePendingPlanReviews()
  // Snapshot of the module Set, renewed when a placement fails so the next assignment moves that review.
  const [unplaceableIds, setUnplaceableIds] = useState<ReadonlySet<string>>(
    () => new Set(unplaceable)
  )

  const worktrees = useMemo(
    () =>
      Object.values(worktreesByRepo)
        .flat()
        .map((w) => ({ id: w.id, path: w.path, repoId: w.repoId })),
    [worktreesByRepo]
  )
  // Reads pending, never the published fronts: publishing feeds back into the store.
  const lanes = useMemo(
    () =>
      assignPlanReviewLanes(pending, {
        inTab,
        pagesOn,
        worktrees,
        sessionReady,
        unplaceable: unplaceableIds,
        stickyLanes
      }),
    [pending, inTab, pagesOn, worktrees, sessionReady, unplaceableIds]
  )

  const lanesRef = useRef(lanes)
  const popupId = useRef<string | null>(null)
  const placed = useRef(new Map<string, PlanReviewFront>())
  const announced = useRef(new Set<string>())
  const reported = useRef(new Map<string, string>())

  useEffect(() => {
    pruneToPending(pending, unplaceable)
    pruneToPending(pending, stickyLanes)
    pruneToPending(pending, reported.current)
  }, [pending])

  useEffect(() => {
    lanesRef.current = lanes
    const popup = lanes.fronts.find((front) => front.placement === 'dialog')
    const id = popup?.request.requestId ?? null
    // Only the popup takes focus, so only it needs somewhere to hand focus back to.
    if (id && id !== popupId.current) {
      rememberFocusBeforeReview()
    }
    popupId.current = id
    // Before the session is ready worktrees may still be loading; a popup then can still move to its tab.
    if (popup && sessionReady) {
      stickyLanes.set(popup.request.requestId, popup.lane)
    }
    setPlanReviewLanes(lanes)
  }, [lanes, sessionReady])

  // 1-3: place every tab/page front, then close plan-review tabs and Pages dots no front holds.
  useEffect(() => {
    if (sessionReady) {
      let failed = false
      const live = new Set<string>()
      for (const front of lanes.fronts) {
        const id = front.request.requestId
        if (front.placement === 'dialog' || !front.worktreeId) {
          continue
        }
        live.add(id)
        if (samePlacement(placed.current.get(id), front)) {
          continue
        }
        if (placeInWorktree(front.worktreeId, front.request, front.placement === 'page')) {
          placed.current.set(id, front)
          stickyLanes.set(id, front.lane)
        } else {
          placed.current.delete(id)
          unplaceable.add(id)
          failed = true
        }
      }
      for (const id of placed.current.keys()) {
        if (!live.has(id)) {
          placed.current.delete(id)
        }
      }
      if (failed) {
        setUnplaceableIds(new Set(unplaceable))
      }
    }
    const state = useAppStore.getState()
    for (const fileId of stalePlanReviewFileIds(state.openFiles, lanes.fronts)) {
      state.closeFile(fileId)
    }
    clearStalePageReviews(
      new Set(
        lanes.fronts.flatMap((front) =>
          front.placement === 'page' && front.worktreeId ? [front.worktreeId] : []
        )
      )
    )
  }, [lanes, sessionReady])

  // 4: one toast per placed tab/page front; an ended or moved review must not link to a dead tab.
  useEffect(() => {
    for (const id of announced.current) {
      if (!placed.current.has(id)) {
        dismissPlanReviewToast(id)
        announced.current.delete(id)
      }
    }
    for (const [id, front] of placed.current) {
      if (!announced.current.has(id)) {
        announced.current.add(id)
        announcePlanReview(front)
      }
    }
  }, [lanes, sessionReady])

  // 5: tells main per review whether it is shown and seen, or held behind its lane's front.
  useEffect(() => {
    const reports = planReviewPlacementReports(lanes, {
      sessionReady,
      unplaceable,
      activeView,
      activeWorktreeId,
      windowFocused
    })
    for (const report of reports) {
      const key = placementReportKey(report)
      if (reported.current.get(report.requestId) === key) {
        continue
      }
      reported.current.set(report.requestId, key)
      void window.api.planAnnotation.shown(report).catch(() => undefined)
    }
  }, [lanes, sessionReady, activeView, activeWorktreeId, windowFocused])

  // 6: clicking the notification brings the review, or the review it waits behind, forward.
  useEffect(
    () =>
      window.api.planAnnotation.onReveal((requestId) =>
        revealPlanReview(lanesRef.current, requestId)
      ),
    []
  )
}
