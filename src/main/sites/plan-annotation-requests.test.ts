import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPlanAnnotationsForTests,
  clearPlanRoundsForTests,
  listPendingPlanAnnotations,
  PLAN_ANNOTATION_RESULT_RETENTION_MS,
  PLAN_ANNOTATION_TIMEOUT_MS,
  awaitPlanAnnotationResult,
  openPlanAnnotation,
  respondPlanAnnotation,
  setPlanAnnotationResolvedSender,
  savePlanAnnotationToPages,
  reportPlanAnnotationPlacement,
  setPlanAnnotationLaneHint,
  setPlanAnnotationPageBinder,
  setPlanAnnotationSender
} from './plan-annotation-requests'
import type {
  PlanAnnotationPlacementReport,
  PlanAnnotationRequest
} from '../../shared/plan-annotation-types'

const sent: PlanAnnotationRequest[] = []
const resolved: string[] = []

function plan(title: string): Omit<PlanAnnotationRequest, 'requestId'> {
  return {
    planPath: `/plans/${title}.md`,
    title,
    content: `# ${title}`,
    agent: 'claude-code',
    project: 'acme',
    round: 1,
    previousContent: null
  }
}

beforeEach(() => {
  sent.length = 0
  resolved.length = 0
  setPlanAnnotationSender((request) => sent.push(request))
  setPlanAnnotationResolvedSender((requestId) => resolved.push(requestId))
})

afterEach(() => {
  clearPlanAnnotationsForTests()
  clearPlanRoundsForTests()
  setPlanAnnotationSender(null)
  setPlanAnnotationResolvedSender(null)
  setPlanAnnotationLaneHint(null)
  vi.useRealTimers()
})

function open(title: string): string {
  const opened = openPlanAnnotation(plan(title))
  if (!('requestId' in opened)) {
    throw new Error('expected the review to open')
  }
  return opened.requestId
}

/** Collects with no wait: the verdict is either already there or it is not. */
function collect(reviewId: string): ReturnType<typeof awaitPlanAnnotationResult> {
  return awaitPlanAnnotationResult(reviewId, 0)
}

describe('openPlanAnnotation', () => {
  it('returns an id at once rather than waiting for the reviewer', () => {
    // Why this matters: an MCP tool call is cancelled at its client's timeout, commonly 30s, so
    // opening a review must never be the thing that blocks.
    const id = open('one')
    expect(id).toMatch(/\S/)
    expect(sent).toHaveLength(1)
  })

  it('hands the verdict to a later collect', async () => {
    const id = open('one')
    respondPlanAnnotation(id, {
      decision: 'annotated',
      annotations: [
        { kind: 'comment', quote: 'do the thing', startLine: 3, endLine: 3, body: 'not like that' }
      ]
    })

    await expect(collect(id)).resolves.toMatchObject({
      status: 'settled',
      result: { decision: 'annotated' }
    })
  })

  it('reports no window rather than opening a review nobody can see', () => {
    setPlanAnnotationSender(null)
    expect(openPlanAnnotation(plan('headless'))).toEqual({ error: 'no-window' })
  })
})

describe('awaitPlanAnnotationResult', () => {
  it('answers pending while the user is still reading, so the caller can poll', async () => {
    const id = open('reading')
    await expect(collect(id)).resolves.toMatchObject({ status: 'pending' })
  })

  it('reports whether a window has put the review on screen', async () => {
    const id = open('seen')
    await expect(collect(id)).resolves.toMatchObject({ onScreen: null })
    expect(
      reportPlanAnnotationPlacement({
        requestId: id,
        onScreen: false,
        placement: 'tab',
        lane: 'project:a',
        ahead: 0
      })?.requestId
    ).toBe(id)
    await expect(collect(id)).resolves.toMatchObject({ onScreen: false })
    reportPlanAnnotationPlacement({
      requestId: id,
      onScreen: true,
      placement: 'tab',
      lane: 'project:a',
      ahead: 0
    })
    // Once seen it stays seen, even if another window reports it off screen.
    reportPlanAnnotationPlacement({
      requestId: id,
      onScreen: false,
      placement: 'tab',
      lane: 'project:a',
      ahead: 0
    })
    await expect(collect(id)).resolves.toMatchObject({ onScreen: true })
  })

  it('ignores a shown report for a review that is not open', () => {
    expect(
      reportPlanAnnotationPlacement({
        requestId: 'missing',
        onScreen: true,
        placement: 'tab',
        lane: 'project:a',
        ahead: 0
      })
    ).toBeNull()
  })

  it('wakes a parked poll the moment the user answers', async () => {
    const id = open('parked')
    const parked = awaitPlanAnnotationResult(id, 60_000)
    respondPlanAnnotation(id, { decision: 'approved', annotations: [] })
    await expect(parked).resolves.toMatchObject({
      status: 'settled',
      result: { decision: 'approved' }
    })
  })

  it('keeps the verdict collectable, because it lands between two polls', async () => {
    const id = open('retained')
    respondPlanAnnotation(id, { decision: 'approved', annotations: [] })

    // Why twice: polling is a retry loop, and a verdict consumed by the first reader would leave
    // an agent that retried with nothing.
    await expect(collect(id)).resolves.toMatchObject({ status: 'settled' })
    await expect(collect(id)).resolves.toMatchObject({ status: 'settled' })
  })

  it('drops a retained verdict once it ages out', async () => {
    vi.useFakeTimers()
    const id = open('stale')
    respondPlanAnnotation(id, { decision: 'approved', annotations: [] })
    await vi.advanceTimersByTimeAsync(PLAN_ANNOTATION_RESULT_RETENTION_MS + 1_000)
    await expect(collect(id)).resolves.toEqual({ status: 'unknown' })
  })

  it('says unknown for an id it never issued, so a caller stops polling', async () => {
    await expect(collect('never-issued')).resolves.toEqual({ status: 'unknown' })
  })

  it('serves every poll parked on the same review', async () => {
    const id = open('shared')
    const both = Promise.all([
      awaitPlanAnnotationResult(id, 60_000),
      awaitPlanAnnotationResult(id, 60_000)
    ])
    respondPlanAnnotation(id, { decision: 'approved', annotations: [] })
    for (const outcome of await both) {
      expect(outcome).toMatchObject({ status: 'settled' })
    }
  })
})

describe('per-review clocks', () => {
  function placedReport(requestId: string, onScreen = true): PlanAnnotationPlacementReport {
    return { requestId, onScreen, placement: 'tab', lane: 'project:r1', ahead: 0 }
  }

  function heldReport(requestId: string, heldBehind: string, ahead = 1) {
    return {
      requestId,
      onScreen: false,
      placement: 'held',
      lane: 'project:r1',
      ahead,
      heldBehind
    } satisfies PlanAnnotationPlacementReport
  }

  const MINUTE = 60_000

  /** Fake timers hold even a zero-length wait, so step them for the poll to answer. */
  async function poll(id: string): ReturnType<typeof collect> {
    const answer = collect(id)
    await vi.advanceTimersByTimeAsync(0)
    return answer
  }

  it('sends every review at once and never drops the second', async () => {
    const first = open('first')
    const second = open('second')

    // Why: windows lane reviews per project, so main no longer decides which one is shown.
    expect(sent.map((request) => request.title)).toEqual(['first', 'second'])
    respondPlanAnnotation(first, { decision: 'approved', annotations: [] })
    await expect(collect(first)).resolves.toMatchObject({ result: { decision: 'approved' } })
    await expect(collect(second)).resolves.toMatchObject({ status: 'pending' })
  })

  it('times a review out on its send timer when no window ever reports', async () => {
    vi.useFakeTimers()
    const id = open('forgotten')
    await expect(poll(id)).resolves.toMatchObject({ shownMs: null })
    await vi.advanceTimersByTimeAsync(PLAN_ANNOTATION_TIMEOUT_MS + 1)
    await expect(poll(id)).resolves.toMatchObject({
      status: 'settled',
      result: { decision: 'dismissed', reason: 'timeout' }
    })
  })

  it('gives a placed review a full timer from the moment it is placed', async () => {
    vi.useFakeTimers()
    const id = open('late')
    await vi.advanceTimersByTimeAsync(20 * MINUTE)
    expect(reportPlanAnnotationPlacement(placedReport(id))?.requestId).toBe(id)
    await vi.advanceTimersByTimeAsync(20 * MINUTE)
    await expect(poll(id)).resolves.toMatchObject({
      status: 'pending',
      shownMs: 20 * MINUTE,
      onScreen: true
    })
    await vi.advanceTimersByTimeAsync(10 * MINUTE + 1)
    await expect(poll(id)).resolves.toMatchObject({ result: { reason: 'timeout' } })
  })

  it('pauses a held review so it does not burn its budget waiting', async () => {
    vi.useFakeTimers()
    const front = open('front')
    const behind = open('behind')
    await vi.advanceTimersByTimeAsync(10 * MINUTE)
    reportPlanAnnotationPlacement(placedReport(front))
    reportPlanAnnotationPlacement(heldReport(behind, front))

    // Past behind's send deadline: only a paused clock keeps it open.
    await vi.advanceTimersByTimeAsync(25 * MINUTE)
    await expect(poll(behind)).resolves.toMatchObject({ status: 'pending', shownMs: null })
  })

  it('gives a held review a send timer when the review it waits behind settles', async () => {
    vi.useFakeTimers()
    const front = open('front')
    const behind = open('behind')
    reportPlanAnnotationPlacement(placedReport(front))
    reportPlanAnnotationPlacement(heldReport(behind, front))
    await vi.advanceTimersByTimeAsync(PLAN_ANNOTATION_TIMEOUT_MS + 1)
    await expect(poll(front)).resolves.toMatchObject({ result: { reason: 'timeout' } })

    // Why: with every window closed nothing would place it again, so it needs its own backstop.
    await expect(poll(behind)).resolves.toMatchObject({ status: 'pending', queuedAhead: 0 })
    await vi.advanceTimersByTimeAsync(PLAN_ANNOTATION_TIMEOUT_MS + 1)
    await expect(poll(behind)).resolves.toMatchObject({ result: { reason: 'timeout' } })
  })

  it('lets placed in one window beat held in another', async () => {
    vi.useFakeTimers()
    const front = open('front')
    const shown = open('shown')
    reportPlanAnnotationPlacement(placedReport(shown, false))
    reportPlanAnnotationPlacement(heldReport(shown, front))
    await vi.advanceTimersByTimeAsync(MINUTE)
    await expect(poll(shown)).resolves.toMatchObject({ shownMs: MINUTE, queuedAhead: 0 })
  })

  it('keeps the send timer when held behind a review that already settled', async () => {
    vi.useFakeTimers()
    const gone = open('gone')
    const left = open('left')
    respondPlanAnnotation(gone, { decision: 'approved', annotations: [] })
    reportPlanAnnotationPlacement(heldReport(left, gone))
    await vi.advanceTimersByTimeAsync(PLAN_ANNOTATION_TIMEOUT_MS + 1)
    await expect(poll(left)).resolves.toMatchObject({ result: { reason: 'timeout' } })
  })

  it('ignores a report for a review that is not open', () => {
    expect(reportPlanAnnotationPlacement(placedReport('missing'))).toBeNull()
  })
})

describe('respondPlanAnnotation', () => {
  it('ignores a second response for the same review', async () => {
    const id = open('once')

    expect(respondPlanAnnotation(id, { decision: 'approved', annotations: [] })).toBe(true)
    // A double submit, or a response racing the timeout, must not throw or overwrite the verdict.
    expect(respondPlanAnnotation(id, { decision: 'annotated', annotations: [] })).toBe(false)
    await expect(collect(id)).resolves.toMatchObject({ result: { decision: 'approved' } })
  })

  it('reports failure for an unknown review', () => {
    expect(respondPlanAnnotation('never-issued', { decision: 'approved', annotations: [] })).toBe(
      false
    )
  })
})

describe('settled announcements', () => {
  it('announces a review answered here, so other windows drop it', async () => {
    const pending = open('answered')
    const id = sent[0]!.requestId

    respondPlanAnnotation(id, { decision: 'approved', annotations: [] })
    await pending

    expect(resolved).toEqual([id])
  })

  it('announces a timeout, which no window would otherwise learn about', async () => {
    vi.useFakeTimers()
    const pending = open('forgotten')
    const id = sent[0]!.requestId

    await vi.advanceTimersByTimeAsync(PLAN_ANNOTATION_TIMEOUT_MS + 1)
    await pending

    // Without this the window keeps a modal that looks live and answers nothing.
    expect(resolved).toEqual([id])
  })
})

describe('queue depth', () => {
  it('follows the lane position a window reported', async () => {
    const front = open('front')
    const second = open('second')
    const third = open('third')
    reportPlanAnnotationPlacement({
      requestId: third,
      onScreen: false,
      placement: 'held',
      lane: 'project:r1',
      ahead: 1,
      heldBehind: front
    })
    // Before any report the estimate counts everything opened earlier under the same hint.
    await expect(collect(second)).resolves.toMatchObject({ queuedAhead: 1 })
    await expect(collect(third)).resolves.toMatchObject({ queuedAhead: 1 })
  })

  it('estimates the open answer from reviews with the same lane hint', async () => {
    setPlanAnnotationLaneHint((input) => `project:${input.project}`)
    const a1 = openPlanAnnotation({ ...plan('a1'), project: 'a' })
    const b1 = openPlanAnnotation({ ...plan('b1'), project: 'b' })
    const a2 = openPlanAnnotation({ ...plan('a2'), project: 'a' })
    expect([a1, b1, a2].map((opened) => 'queuedAhead' in opened && opened.queuedAhead)).toEqual([
      0, 0, 1
    ])
    const id = 'requestId' in a2 ? a2.requestId : ''
    await expect(collect(id)).resolves.toMatchObject({ queuedAhead: 1 })
  })

  it('falls back to one shared lane when the hint throws', () => {
    setPlanAnnotationLaneHint(() => {
      throw new Error('store not ready')
    })
    open('first')
    expect(openPlanAnnotation(plan('second'))).toMatchObject({ queuedAhead: 1 })
  })

  it('lists pending reviews oldest first', () => {
    open('first')
    const middle = open('middle')
    open('last')
    respondPlanAnnotation(middle, { decision: 'approved', annotations: [] })
    expect(listPendingPlanAnnotations().map((request) => request.title)).toEqual(['first', 'last'])
  })
})

describe('round memory', () => {
  function openAt(planPath: string, content: string) {
    return openPlanAnnotation({
      planPath,
      title: 'plan.md',
      content,
      agent: 'omp',
      project: null
    })
  }

  function openInline(content: string) {
    return openPlanAnnotation({
      planPath: null,
      title: 'Plan',
      content,
      agent: 'omp',
      project: null
    })
  }

  it('numbers a plan across transports and hands back the previous text', () => {
    // Why here and not per transport: the MCP tool and the extension both review the same plans,
    // and a count that restarts at the other door mislabels the modal's round and its diff.
    const first = openAt('/plans/ship.md', 'first draft')
    const second = openAt('/plans/ship.md', 'second draft')

    expect(first).toMatchObject({ round: 1 })
    expect(second).toMatchObject({ round: 2 })
    expect(listPendingPlanAnnotations().map((request) => request.previousContent)).toEqual([
      null,
      'first draft'
    ])
  })

  it('counts each plan on its own, and an inline plan by its title and agent', () => {
    expect(openAt('/plans/a.md', 'a')).toMatchObject({ round: 1 })
    expect(openAt('/plans/b.md', 'b')).toMatchObject({ round: 1 })
    expect(openInline('one')).toMatchObject({ round: 1 })
    expect(openInline('two')).toMatchObject({ round: 2 })
    expect(
      openPlanAnnotation({
        planPath: null,
        title: 'Other',
        content: 'x',
        agent: 'omp',
        project: null
      })
    ).toMatchObject({ round: 1 })
  })

  it('keeps a review on the page its binder chose and reports page_id on settle', async () => {
    const seen: unknown[] = []
    setPlanAnnotationPageBinder((_input, prior) => {
      seen.push(prior)
      return { scopeKey: 'repo:r1', pageId: 'p_plan' }
    })
    try {
      const first = openAt('/plans/paged.md', 'v1')
      expect(first).toMatchObject({ pageId: 'p_plan' })
      openAt('/plans/paged.md', 'v2')
      expect(seen).toEqual([null, { scopeKey: 'repo:r1', pageId: 'p_plan' }])
      expect(listPendingPlanAnnotations()[0]?.page).toEqual({
        scopeKey: 'repo:r1',
        pageId: 'p_plan'
      })
      const id = 'requestId' in first ? first.requestId : ''
      respondPlanAnnotation(id, { decision: 'approved', annotations: [] })
      await expect(awaitPlanAnnotationResult(id, 0)).resolves.toMatchObject({
        status: 'settled',
        result: { pageId: 'p_plan' }
      })
    } finally {
      setPlanAnnotationPageBinder(null)
    }
  })

  it('moves an open review onto a page on "Add to Pages" and keeps it there next round', () => {
    const calls: unknown[] = []
    setPlanAnnotationPageBinder((input, prior, options) => {
      calls.push({ folder: input.pagesFolder, prior, force: options?.force === true })
      return options?.force || prior ? { scopeKey: 'repo:r1', pageId: 'p_added' } : null
    })
    try {
      const first = openAt('/plans/added.md', 'v1')
      expect(first).not.toHaveProperty('pageId')
      const id = 'requestId' in first ? first.requestId : ''
      sent.length = 0
      expect(savePlanAnnotationToPages(id, 'Specs/Q4')).toEqual({
        scopeKey: 'repo:r1',
        pageId: 'p_added'
      })
      expect(sent[0]).toMatchObject({
        requestId: id,
        page: { pageId: 'p_added' },
        pageIsSource: false
      })
      respondPlanAnnotation(id, { decision: 'approved', annotations: [] })
      expect(openAt('/plans/added.md', 'v2')).toMatchObject({ round: 2, pageId: 'p_added' })
      expect(calls.at(1)).toEqual({ folder: 'Specs/Q4', prior: null, force: true })
      expect(calls.at(2)).toMatchObject({ prior: { pageId: 'p_added' }, force: false })
    } finally {
      setPlanAnnotationPageBinder(null)
    }
  })

  it('resends "Add to Pages" for a review that is not the oldest', () => {
    setPlanAnnotationPageBinder((_input, _prior, options) =>
      options?.force ? { scopeKey: 'repo:r1', pageId: 'p_later' } : null
    )
    try {
      openAt('/plans/older.md', 'a')
      const later = openAt('/plans/later.md', 'b')
      const id = 'requestId' in later ? later.requestId : ''
      sent.length = 0
      savePlanAnnotationToPages(id, null)
      expect(sent).toHaveLength(1)
      expect(sent[0]).toMatchObject({ requestId: id, page: { pageId: 'p_later' } })
    } finally {
      setPlanAnnotationPageBinder(null)
    }
  })

  it('still opens the review when the binder throws', () => {
    setPlanAnnotationPageBinder(() => {
      throw new Error('disk full')
    })
    try {
      const opened = openAt('/plans/broken.md', 'x')
      expect(opened).toMatchObject({ round: 1 })
      expect(opened).not.toHaveProperty('pageId')
    } finally {
      setPlanAnnotationPageBinder(null)
    }
  })

  it('lets a caller that keeps its own count specify the round', () => {
    const opened = openPlanAnnotation({ ...plan('legacy'), round: 5, previousContent: 'prior' })
    expect(opened).toMatchObject({ round: 5 })
    expect(listPendingPlanAnnotations()[0]?.previousContent).toBe('prior')
  })

  it('reports how many reviews settle before the one just opened', () => {
    expect(openAt('/plans/ahead.md', 'a')).toMatchObject({ queuedAhead: 0 })
    expect(openAt('/plans/behind.md', 'b')).toMatchObject({ queuedAhead: 1 })
  })
})
