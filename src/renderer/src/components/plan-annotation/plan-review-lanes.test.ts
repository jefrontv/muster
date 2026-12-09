import { describe, expect, it } from 'vitest'
import type { PlanAnnotationRequest } from '../../../../shared/plan-annotation-types'
import { assignPlanReviewLanes, stalePlanReviewFileIds } from './plan-review-lanes'
import type { PlanReviewLaneContext } from './plan-review-lanes'

const worktrees = [
  { id: 'a::/work/a', path: '/work/a', repoId: 'a' },
  { id: 'a::/work/a-feature', path: '/work/a-feature', repoId: 'a' },
  { id: 'b::/work/b', path: '/work/b', repoId: 'b' },
  { id: 'folder::/work/notes', path: '/work/notes', repoId: 'folder' },
  { id: 'ssh::/srv/app', path: '/srv/app', repoId: 'ssh' }
]

function review(
  requestId: string,
  fields: Partial<PlanAnnotationRequest> = {}
): PlanAnnotationRequest {
  return {
    requestId,
    planPath: null,
    title: requestId,
    content: '',
    agent: null,
    project: null,
    round: 1,
    previousContent: null,
    ...fields
  }
}

function ctx(fields: Partial<PlanReviewLaneContext> = {}): PlanReviewLaneContext {
  return {
    inTab: true,
    pagesOn: true,
    worktrees,
    sessionReady: true,
    unplaceable: new Set(),
    stickyLanes: new Map(),
    ...fields
  }
}

function frontIds(result: ReturnType<typeof assignPlanReviewLanes>): Record<string, string> {
  return Object.fromEntries(result.fronts.map((f) => [f.lane, f.request.requestId]))
}

describe('assignPlanReviewLanes', () => {
  it('shows one front per project when two projects ask at once', () => {
    const result = assignPlanReviewLanes(
      [
        review('r1', { cwd: '/work/a', openedAt: 1 }),
        review('r2', { cwd: '/work/b', openedAt: 2 })
      ],
      ctx()
    )
    expect(frontIds(result)).toEqual({ 'project:a': 'r1', 'project:b': 'r2' })
    expect(result.fronts.map((f) => f.placement)).toEqual(['tab', 'tab'])
    expect(result.fronts.map((f) => f.worktreeId)).toEqual(['a::/work/a', 'b::/work/b'])
    expect(result.held).toEqual([])
  })

  it('queues a second review from the same project behind the first', () => {
    const result = assignPlanReviewLanes(
      [
        review('r1', { cwd: '/work/a', openedAt: 1 }),
        review('r2', { cwd: '/work/a-feature', openedAt: 2 })
      ],
      ctx()
    )
    expect(result.fronts).toHaveLength(1)
    expect(result.fronts[0]).toMatchObject({ lane: 'project:a', waiting: 1 })
    expect(result.held).toEqual([
      {
        request: expect.objectContaining({ requestId: 'r2' }),
        lane: 'project:a',
        ahead: 1,
        heldBehind: 'r1'
      }
    ])
  })

  it('in popup mode queues path reviews in one popup lane while page reviews keep their project', () => {
    const page = { scopeKey: 'repo:b', pageId: 'p1' }
    const result = assignPlanReviewLanes(
      [
        review('r1', { cwd: '/work/a', openedAt: 1 }),
        review('r2', { cwd: '/work/b', openedAt: 2 }),
        review('r3', { cwd: '/work/b', page, openedAt: 3 })
      ],
      ctx({ inTab: false })
    )
    expect(frontIds(result)).toEqual({ popup: 'r1', 'project:b': 'r3' })
    expect(result.fronts.find((f) => f.lane === 'project:b')?.placement).toBe('page')
    expect(result.held).toMatchObject([{ lane: 'popup', heldBehind: 'r1', ahead: 1 }])
  })

  it('sends an unmatched review to the popup while other projects keep their tabs', () => {
    const result = assignPlanReviewLanes(
      [
        review('r1', { cwd: '/work/a', openedAt: 1 }),
        review('r2', { cwd: '/elsewhere', openedAt: 2 })
      ],
      ctx()
    )
    expect(frontIds(result)).toEqual({ 'project:a': 'r1', popup: 'r2' })
    expect(result.fronts.find((f) => f.lane === 'popup')).toMatchObject({
      placement: 'dialog',
      worktreeId: null
    })
  })

  it('moves an unplaceable review to the popup lane', () => {
    const result = assignPlanReviewLanes(
      [
        review('r1', { cwd: '/work/a', openedAt: 1 }),
        review('r2', { cwd: '/work/b', openedAt: 2 })
      ],
      ctx({ unplaceable: new Set(['r2']) })
    )
    expect(frontIds(result)).toEqual({ 'project:a': 'r1', popup: 'r2' })
  })

  it('keeps only one popup front', () => {
    const result = assignPlanReviewLanes(
      [review('r1', { openedAt: 1 }), review('r2', { openedAt: 2 }), review('r3', { openedAt: 3 })],
      ctx()
    )
    expect(result.fronts.filter((f) => f.placement === 'dialog')).toHaveLength(1)
    expect(result.held.map((h) => [h.request.requestId, h.ahead])).toEqual([
      ['r2', 1],
      ['r3', 2]
    ])
  })

  it('lanes a page review in project B by the agent project A', () => {
    const page = { scopeKey: 'repo:b', pageId: 'p1' }
    const result = assignPlanReviewLanes([review('r1', { cwd: '/work/a', page })], ctx())
    expect(result.fronts[0]).toMatchObject({
      lane: 'project:a',
      placement: 'page',
      worktreeId: 'a::/work/a'
    })
  })

  it('holds sticky lanes after worktrees change', () => {
    const pending = [
      review('r1', { cwd: '/work/a', openedAt: 1 }),
      review('r2', { cwd: '/work/b', openedAt: 2 })
    ]
    // Placed as a popup before worktrees loaded: stays a popup.
    const popup = assignPlanReviewLanes(pending, ctx({ stickyLanes: new Map([['r1', 'popup']]) }))
    expect(frontIds(popup)).toEqual({ popup: 'r1', 'project:b': 'r2' })
    // Placed in project B, then setting turned off: keeps its tab.
    const tab = assignPlanReviewLanes(
      pending,
      ctx({ inTab: false, stickyLanes: new Map([['r2', 'project:b']]) })
    )
    expect(tab.fronts.find((f) => f.request.requestId === 'r2')).toMatchObject({
      lane: 'project:b',
      placement: 'tab'
    })
    // Its project's worktree vanished: falls to the popup.
    const gone = assignPlanReviewLanes(
      pending,
      ctx({
        worktrees: worktrees.filter((w) => w.repoId !== 'b'),
        stickyLanes: new Map([['r2', 'project:b']])
      })
    )
    expect(gone.fronts.find((f) => f.request.requestId === 'r2')?.lane).toBe('popup')
  })

  it('re-lanes held reviews freely but never ahead of a placed one', () => {
    const result = assignPlanReviewLanes(
      [
        review('early', { cwd: '/work/a', openedAt: 1 }),
        review('placed', { cwd: '/work/a', openedAt: 2 })
      ],
      ctx({ stickyLanes: new Map([['placed', 'project:a']]) })
    )
    expect(frontIds(result)).toEqual({ 'project:a': 'placed' })
    expect(result.held).toMatchObject([{ heldBehind: 'placed' }])
  })

  it('orders a lane by openedAt, then input order', () => {
    const result = assignPlanReviewLanes(
      [
        review('late', { cwd: '/work/a', openedAt: 5 }),
        review('tie-1', { cwd: '/work/a', openedAt: 2 }),
        review('tie-2', { cwd: '/work/a', openedAt: 2 }),
        review('unknown', { cwd: '/work/a' })
      ],
      ctx()
    )
    expect(result.lanes.get('project:a')?.map((r) => r.requestId)).toEqual([
      'tie-1',
      'tie-2',
      'late',
      'unknown'
    ])
  })

  it('gives folder and SSH projects their own lanes', () => {
    const result = assignPlanReviewLanes(
      [
        review('r1', { cwd: '/work/notes', openedAt: 1 }),
        review('r2', { cwd: '/srv/app/src', openedAt: 2 }),
        review('r3', { cwd: '/work/a', openedAt: 3 })
      ],
      ctx()
    )
    expect(frontIds(result)).toEqual({
      'project:folder': 'r1',
      'project:ssh': 'r2',
      'project:a': 'r3'
    })
  })

  it('keeps tab lanes before the session is ready', () => {
    const result = assignPlanReviewLanes(
      [review('r1', { cwd: '/work/a' })],
      ctx({ sessionReady: false })
    )
    expect(result.fronts[0]).toMatchObject({ lane: 'project:a', placement: 'tab' })
  })
})

describe('stalePlanReviewFileIds', () => {
  const tabA = {
    id: 'tab-a',
    worktreeId: 'a::/work/a',
    mode: 'plan-review',
    planReview: { requestId: 'r1' }
  }
  const frontA = { request: review('r1'), placement: 'tab' as const, worktreeId: 'a::/work/a' }
  const frontB = { request: review('r2'), placement: 'tab' as const, worktreeId: 'b::/work/b' }

  it('does not close the first project tab when a second project review arrives', () => {
    const tabB = {
      id: 'tab-b',
      worktreeId: 'b::/work/b',
      mode: 'plan-review',
      planReview: { requestId: 'r2' }
    }
    expect(stalePlanReviewFileIds([tabA, tabB], [frontA, frontB])).toEqual([])
  })

  it('closes a tab whose review is no longer a tab front, or sits in another worktree', () => {
    const moved = { ...tabA, id: 'tab-moved', worktreeId: 'a::/work/a-feature' }
    const pageFront = { ...frontA, placement: 'page' as const }
    expect(stalePlanReviewFileIds([tabA, moved], [frontA])).toEqual(['tab-moved'])
    expect(stalePlanReviewFileIds([tabA], [pageFront])).toEqual(['tab-a'])
  })

  it('ignores files that are not plan reviews', () => {
    expect(stalePlanReviewFileIds([{ id: 'f', worktreeId: 'x', mode: 'edit' }], [])).toEqual([])
  })
})
