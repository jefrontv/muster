import { describe, expect, it } from 'vitest'
import type { PlanAnnotationOpenInput } from '../../shared/plan-annotation-types'
import { planReviewLaneHint, type PlanReviewLaneHintDeps } from './plan-review-lane-hint'

const repos = [
  { id: 'r1', displayName: 'Alpha', path: '/code/alpha' },
  { id: 'r2', displayName: 'Beta', path: '/code/beta' }
]

function deps(settings: ReturnType<PlanReviewLaneHintDeps['settings']>): PlanReviewLaneHintDeps {
  return { repos: () => repos, settings: () => settings }
}

function input(overrides: Partial<PlanAnnotationOpenInput> = {}): PlanAnnotationOpenInput {
  return {
    planPath: null,
    title: 'Plan',
    content: '# Plan',
    agent: 'claude-code',
    project: null,
    ...overrides
  }
}

const tabs = { planReviewInProjectTab: true, experimentalProjectPages: true }
const popup = { planReviewInProjectTab: false, experimentalProjectPages: true }

describe('planReviewLaneHint', () => {
  it('lanes a review by the project holding the agent folder', () => {
    expect(planReviewLaneHint(deps(tabs), input({ cwd: '/code/beta/src' }))).toBe('project:r2')
  })

  it('treats an unset tab setting as on', () => {
    expect(planReviewLaneHint(deps({}), input({ cwd: '/code/alpha' }))).toBe('project:r1')
  })

  it('uses the popup lane when reviews open in the popup', () => {
    expect(planReviewLaneHint(deps(popup), input({ cwd: '/code/alpha' }))).toBe('popup')
  })

  it('keeps a project lane for a page review in popup mode', () => {
    const paged = input({ cwd: '/code/alpha', page: { scopeKey: 'repo:r2', pageId: 'p1' } })
    expect(planReviewLaneHint(deps(popup), paged)).toBe('project:r1')
  })

  it('falls back to the page repo when no project holds the agent folder', () => {
    const paged = input({ cwd: '/elsewhere', page: { scopeKey: 'repo:r2', pageId: 'p1' } })
    expect(planReviewLaneHint(deps(tabs), paged)).toBe('project:r2')
    expect(planReviewLaneHint(deps(popup), paged)).toBe('project:r2')
  })

  it('ignores the page while Pages is off', () => {
    const paged = input({ page: { scopeKey: 'repo:r2', pageId: 'p1' } })
    const pagesOff = { planReviewInProjectTab: true, experimentalProjectPages: false }
    expect(planReviewLaneHint(deps(pagesOff), paged)).toBe('popup')
    expect(planReviewLaneHint(deps({ ...pagesOff, planReviewInProjectTab: false }), paged)).toBe(
      'popup'
    )
  })

  it('does not take a lane from a project-group page', () => {
    const grouped = input({ page: { scopeKey: 'group:g1', pageId: 'p1' } })
    expect(planReviewLaneHint(deps(tabs), grouped)).toBe('popup')
  })

  it('falls back to the project holding the plan file', () => {
    const byPath = input({ cwd: '/elsewhere', planPath: '/code/alpha/plan.md' })
    expect(planReviewLaneHint(deps(tabs), byPath)).toBe('project:r1')
  })

  it('uses the popup lane when nothing matches', () => {
    expect(planReviewLaneHint(deps(tabs), input({ cwd: '/elsewhere' }))).toBe('popup')
    expect(planReviewLaneHint(deps(null), input())).toBe('popup')
  })
})
