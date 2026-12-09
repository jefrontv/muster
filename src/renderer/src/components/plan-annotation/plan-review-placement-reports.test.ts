import { describe, expect, it } from 'vitest'
import type { PlanAnnotationRequest } from '../../../../shared/plan-annotation-types'
import { assignPlanReviewLanes } from './plan-review-lanes'
import { placementReportKey, planReviewPlacementReports } from './plan-review-placement-reports'
import type { PlanReviewReportContext } from './plan-review-placement-reports'

const worktrees = [
  { id: 'a::/work/a', path: '/work/a', repoId: 'a' },
  { id: 'b::/work/b', path: '/work/b', repoId: 'b' }
]

function review(requestId: string, cwd: string | null, openedAt: number): PlanAnnotationRequest {
  return {
    requestId,
    planPath: null,
    title: requestId,
    content: '',
    agent: null,
    project: null,
    cwd,
    openedAt,
    round: 1,
    previousContent: null
  }
}

function lanesFor(pending: PlanAnnotationRequest[], inTab = true) {
  return assignPlanReviewLanes(pending, {
    inTab,
    pagesOn: false,
    worktrees,
    sessionReady: true,
    unplaceable: new Set(),
    stickyLanes: new Map()
  })
}

const ctx: PlanReviewReportContext = {
  sessionReady: true,
  unplaceable: new Set(),
  activeView: 'terminal',
  activeWorktreeId: 'a::/work/a',
  windowFocused: true
}

describe('planReviewPlacementReports', () => {
  it('reports each project front with its own onScreen', () => {
    const reports = planReviewPlacementReports(
      lanesFor([review('ra', '/work/a', 1), review('rb', '/work/b', 2)]),
      ctx
    )
    expect(reports).toEqual([
      { requestId: 'ra', placement: 'tab', onScreen: true, lane: 'project:a', ahead: 0 },
      { requestId: 'rb', placement: 'tab', onScreen: false, lane: 'project:b', ahead: 0 }
    ])
  })

  it('reports a review behind its lane front as held', () => {
    const reports = planReviewPlacementReports(
      lanesFor([
        review('a1', '/work/a', 1),
        review('a2', '/work/a', 2),
        review('a3', '/work/a', 3)
      ]),
      ctx
    )
    expect(reports.slice(1)).toEqual([
      {
        requestId: 'a2',
        placement: 'held',
        onScreen: false,
        lane: 'project:a',
        ahead: 1,
        heldBehind: 'a1'
      },
      {
        requestId: 'a3',
        placement: 'held',
        onScreen: false,
        lane: 'project:a',
        ahead: 2,
        heldBehind: 'a1'
      }
    ])
  })

  it('waits for the session before reporting tab fronts, but not the popup', () => {
    const lanes = lanesFor([review('ra', '/work/a', 1), review('loose', '/elsewhere', 2)])
    const reports = planReviewPlacementReports(lanes, { ...ctx, sessionReady: false })
    expect(reports.map((r) => [r.requestId, r.placement])).toEqual([['loose', 'dialog']])
  })

  it('counts the popup on screen only while the window has focus', () => {
    const lanes = lanesFor([review('ra', '/work/a', 1)], false)
    expect(planReviewPlacementReports(lanes, ctx)[0]).toMatchObject({
      placement: 'dialog',
      onScreen: true,
      lane: 'popup'
    })
    expect(planReviewPlacementReports(lanes, { ...ctx, windowFocused: false })[0].onScreen).toBe(
      false
    )
  })

  it('skips a tab front whose placement failed until it reaches the popup lane', () => {
    const lanes = lanesFor([review('ra', '/work/a', 1)])
    expect(planReviewPlacementReports(lanes, { ...ctx, unplaceable: new Set(['ra']) })).toEqual([])
  })
})

describe('placementReportKey', () => {
  it('changes when onScreen or lane position changes', () => {
    const base = { requestId: 'r', placement: 'tab' as const, onScreen: true, lane: 'x', ahead: 0 }
    expect(placementReportKey(base)).toBe(placementReportKey({ ...base }))
    expect(placementReportKey(base)).not.toBe(placementReportKey({ ...base, onScreen: false }))
    expect(placementReportKey({ ...base, placement: 'held', ahead: 1 })).not.toBe(
      placementReportKey({ ...base, placement: 'held', ahead: 2 })
    )
  })
})
