// Pending `annotate_plan` reviews, their per-review clocks, and the verdicts agents collect.
//
// Ported from chat-connector-confirm.ts, with one addition it does not need: reviews queue. Two
// agents each spawn their own `--site-mcp` process, so two can arrive at one GUI at once, and a
// concurrent tool (see SiteMcpTool.concurrent) lets a single agent do it too. Every review goes to
// the windows at once; each window lanes them per project (one shared popup lane) and reports what
// it placed and what it holds behind another, so reviews in one lane wait their turn.

import { randomUUID } from 'node:crypto'
import type {
  PlanAnnotationOpenInput,
  PlanAnnotationPlacementReport,
  PlanAnnotationRequest,
  PlanAnnotationResult,
  PlanReviewPageRef
} from '../../shared/plan-annotation-types'
import { PLAN_REVIEW_POPUP_LANE } from '../../shared/plan-review-lane-key'
import { planReviewKey, recallPlanRound, rememberPlanRound } from './plan-annotation-round-memory'
import {
  applyPlacementReport,
  releaseHeldClock,
  sentReviewClock,
  stopReviewClock,
  type PlanReviewClock
} from './plan-annotation-review-clock'

export { PLAN_ANNOTATION_TIMEOUT_MS } from './plan-annotation-review-clock'
export { clearPlanRoundsForTests } from './plan-annotation-round-memory'

type PendingReview = {
  request: PlanAnnotationRequest
  openedAt: number
  /** Main's guess at the lane, used until a window reports one. */
  hint: string
  clock: PlanReviewClock
}

/** A review still open: how long since it was sent, and whether it has reached the screen. */
export type PlanAnnotationPending = {
  status: 'pending'
  openedMs: number
  /** Null until a window places it. */
  shownMs: number | null
  /** Reviews ahead of it in its lane. */
  queuedAhead: number
  /** True once a window showed it to the user; false when only placed off screen; null if no window has said. */
  onScreen: boolean | null
  /** Lane key a window reported, else main's hint; lets agents word the queue. */
  lane: string
}

type Waiter = {
  resolve: (
    outcome: { status: 'settled'; result: PlanAnnotationResult } | PlanAnnotationPending
  ) => void
  timer: ReturnType<typeof setTimeout>
}

/**
 * How long a verdict stays collectable after the person answers.
 *
 * Why keep it at all: the caller is polling, so the answer almost always lands between two polls
 * and has to be waiting when the next one arrives. Long enough to survive a retry or a
 * rate-limited agent, short enough that a forgotten review is not a permanent leak.
 */
export const PLAN_ANNOTATION_RESULT_RETENTION_MS = 900_000

/** Insertion-ordered, i.e. oldest first. */
const queue = new Map<string, PendingReview>()

/** Answered reviews, kept for PLAN_ANNOTATION_RESULT_RETENTION_MS so a later poll can collect. */
const settled = new Map<
  string,
  { result: PlanAnnotationResult; timer: ReturnType<typeof setTimeout> }
>()

/** Polls currently parked on a review. More than one is normal: an agent may retry. */
const waiters = new Map<string, Set<Waiter>>()

/** Saves the plan to a Pages page and names it; null leaves the review off Pages. */
export type PlanReviewPageBinder = (
  input: PlanAnnotationOpenInput,
  prior: PlanReviewPageRef | null,
  options?: { force?: boolean }
) => PlanReviewPageRef | null

let bindPage: PlanReviewPageBinder | null = null

export function setPlanAnnotationPageBinder(binder: PlanReviewPageBinder | null): void {
  bindPage = binder
}

/** Guesses a review's lane key at open time; see plan-review-lane-hint.ts. */
export type PlanReviewLaneHint = (input: PlanAnnotationOpenInput) => string

let laneHint: PlanReviewLaneHint | null = null

export function setPlanAnnotationLaneHint(hint: PlanReviewLaneHint | null): void {
  laneHint = hint
}

function hintFor(input: PlanAnnotationOpenInput): string {
  try {
    return laneHint?.(input) ?? PLAN_REVIEW_POPUP_LANE
  } catch {
    return PLAN_REVIEW_POPUP_LANE
  }
}

/** Estimate only: reviews opened earlier under the same hint. A window's report replaces it. */
function hintedAhead(requestId: string, hint: string): number {
  let ahead = 0
  for (const [id, entry] of queue) {
    if (id === requestId) {
      break
    }
    if (entry.hint === hint) {
      ahead += 1
    }
  }
  return ahead
}

function pageFor(
  input: PlanAnnotationOpenInput,
  prior: PlanReviewPageRef | null,
  options?: { force?: boolean }
) {
  if (!bindPage) {
    return input.page ?? null
  }
  try {
    return bindPage(input, prior, options)
  } catch (error) {
    // A Pages failure must not cost the review; it falls back to the plan-review tab.
    console.warn('[plan-review] could not save the plan to Pages:', error)
    return null
  }
}

let sendRequest: ((request: PlanAnnotationRequest) => void) | null = null
let sendResolved: ((requestId: string) => void) | null = null

/** Production wiring broadcasts to every BrowserWindow; tests inject a spy. */
export function setPlanAnnotationSender(
  sender: ((request: PlanAnnotationRequest) => void) | null
): void {
  sendRequest = sender
}

/**
 * Announces that a review is no longer answerable.
 *
 * Why every window needs this: a review can settle without the window showing it being the one that
 * answered — a timeout, or a second window submitting first. Without the announcement that window
 * keeps a dead modal on screen, and answering it silently does nothing.
 */
export function setPlanAnnotationResolvedSender(
  sender: ((requestId: string) => void) | null
): void {
  sendResolved = sender
}

function send(request: PlanAnnotationRequest): void {
  try {
    sendRequest?.(request)
  } catch {
    // A destroyed window mid-send falls through to the review's timer.
  }
}

function expire(requestId: string): void {
  const entry = queue.get(requestId)
  if (entry) {
    settle(entry, { decision: 'dismissed', annotations: [], reason: 'timeout' })
  }
}

function settle(entry: PendingReview, result: PlanAnnotationResult): void {
  stopReviewClock(entry.clock)
  const requestId = entry.request.requestId
  queue.delete(requestId)
  for (const [id, other] of queue) {
    if (other.clock.heldBehind === requestId) {
      releaseHeldClock(other.clock, () => expire(id))
    }
  }

  // Retained before the waiters are woken, so a poll that arrives in between still collects it.
  const expiry = setTimeout(() => settled.delete(requestId), PLAN_ANNOTATION_RESULT_RETENTION_MS)
  expiry.unref?.()
  settled.set(requestId, { result, timer: expiry })

  const parked = waiters.get(requestId)
  waiters.delete(requestId)
  for (const waiter of parked ?? []) {
    clearTimeout(waiter.timer)
    waiter.resolve({ status: 'settled', result })
  }

  try {
    sendResolved?.(requestId)
  } catch {
    // A destroyed window mid-broadcast must not stop the review from resolving.
  }
}

/**
 * Opens a review, sends it to every window and returns at once.
 *
 * Why not a promise that resolves when the person answers: an MCP tool call is answered inside the
 * client's request timeout, and most harnesses cap that around 30 seconds. A review takes minutes,
 * so anything that blocks for its whole duration is dead on arrival. The caller gets an id and
 * collects the verdict with awaitPlanAnnotationResult, in waits it can size to its own ceiling.
 *
 * Round counting happens here because several transports review the same plans, and a caller
 * cannot be the authority on how many times this plan has been seen. `queuedAhead` estimates the
 * reviews ahead in this one's lane, from the lane hint, since no window has reported yet.
 */
export function openPlanAnnotation(
  input: PlanAnnotationOpenInput
):
  | { requestId: string; round: number; queuedAhead: number; pageId?: string }
  | { error: 'no-window' } {
  if (!sendRequest) {
    // No window is listening, and there is no headless way to ask a person.
    return { error: 'no-window' }
  }
  const key = planReviewKey(input)
  const prior = recallPlanRound(key)
  const round = input.round ?? (prior ? prior.round + 1 : 1)
  const previousContent = input.previousContent ?? prior?.content ?? null
  const page = pageFor(input, prior?.page ?? null)
  rememberPlanRound(key, { round, content: input.content, page })
  const requestId = randomUUID()
  const openedAt = Date.now()
  const request: PlanAnnotationRequest = {
    ...input,
    page,
    pageIsSource: Boolean(page && input.page),
    openedAt,
    requestId,
    round,
    previousContent
  }
  const hint = hintFor(request)
  const queuedAhead = hintedAhead(requestId, hint)
  queue.set(requestId, {
    request,
    openedAt,
    hint,
    clock: sentReviewClock(() => expire(requestId))
  })
  send(request)
  return { requestId, round, queuedAhead, ...(page ? { pageId: page.pageId } : {}) }
}

/**
 * Waits up to `timeoutMs` for a verdict.
 *
 * `pending` is a normal answer, not a failure: the caller polls again. `unknown` means the id was
 * never issued or its result has aged out, which is the caller's cue to stop rather than poll a
 * review that will never arrive.
 */
export function awaitPlanAnnotationResult(
  requestId: string,
  timeoutMs: number
): Promise<
  | { status: 'settled'; result: PlanAnnotationResult }
  | PlanAnnotationPending
  | { status: 'unknown' }
> {
  const done = settled.get(requestId)
  if (done) {
    return Promise.resolve({ status: 'settled' as const, result: done.result })
  }
  const entry = queue.get(requestId)
  if (!entry) {
    return Promise.resolve({ status: 'unknown' as const })
  }
  const { promise, resolve } = Promise.withResolvers<
    { status: 'settled'; result: PlanAnnotationResult } | PlanAnnotationPending
  >()
  const waiter: Waiter = {
    resolve,
    timer: setTimeout(
      () => {
        waiters.get(requestId)?.delete(waiter)
        resolve(pendingFor(requestId, entry))
      },
      Math.max(0, timeoutMs)
    )
  }
  waiter.timer.unref?.()
  const forId = waiters.get(requestId) ?? new Set<Waiter>()
  forId.add(waiter)
  waiters.set(requestId, forId)
  return promise
}

function pendingFor(requestId: string, entry: PendingReview): PlanAnnotationPending {
  const now = Date.now()
  const { clock } = entry
  return {
    status: 'pending',
    openedMs: now - entry.openedAt,
    shownMs: clock.shownAt === null ? null : now - clock.shownAt,
    queuedAhead: clock.ahead ?? hintedAhead(requestId, entry.hint),
    lane: clock.lane ?? entry.hint,
    onScreen: clock.onScreen
  }
}

/**
 * A window's report of where it put the review: placed (re-arms a full timer once) or held behind
 * its lane's front (pauses the timer). Returns the request while it is open, so the caller can
 * announce it.
 */
export function reportPlanAnnotationPlacement(
  report: PlanAnnotationPlacementReport
): PlanAnnotationRequest | null {
  const entry = queue.get(report.requestId)
  if (!entry) {
    return null
  }
  // Behind a front that already settled nothing would release it, so it keeps its send timer.
  const frontOpen = report.heldBehind ? queue.has(report.heldBehind) : false
  if (report.placement !== 'held' || frontOpen) {
    applyPlacementReport(entry.clock, report, () => expire(report.requestId))
  }
  return entry.request
}

export function respondPlanAnnotation(requestId: string, result: PlanAnnotationResult): boolean {
  const entry = queue.get(requestId)
  if (!entry) {
    // Already settled — a double submit, or a response racing the timeout.
    return false
  }
  const page = entry.request.page
  settle(entry, page ? { ...result, pageId: page.pageId } : result)
  return true
}

/**
 * "Add to Pages": saves an open path/content review as a page and resends it, so the window moves
 * the review onto that page. Later rounds of the plan keep updating the same page.
 */
export function savePlanAnnotationToPages(
  requestId: string,
  pagesFolder: string | null
): PlanReviewPageRef | null {
  const entry = queue.get(requestId)
  if (!entry || entry.request.page) {
    return entry?.request.page ?? null
  }
  const key = planReviewKey(entry.request)
  const page = pageFor({ ...entry.request, pagesFolder }, null, { force: true })
  if (!page) {
    return null
  }
  entry.request = { ...entry.request, page, pageIsSource: false }
  entry.hint = hintFor(entry.request)
  const memo = recallPlanRound(key)
  if (memo) {
    rememberPlanRound(key, { ...memo, page })
  }
  // Every window holds every review, so the move reaches whichever lane shows it.
  send(entry.request)
  return page
}

/** True once a window reported the review on screen; null once it is no longer open. */
export function isPlanAnnotationOnScreen(requestId: string): boolean | null {
  const entry = queue.get(requestId)
  return entry ? entry.clock.onScreen === true : null
}

/** Every review still waiting, oldest first. Lets a reopened window rebuild its lanes. */
export function listPendingPlanAnnotations(): PlanAnnotationRequest[] {
  return [...queue.values()].map((entry) => entry.request)
}

/** Test-only: dismiss and clear everything outstanding, including retained verdicts. */
export function clearPlanAnnotationsForTests(): void {
  // Deleting the current entry mid-iteration is safe for a Map iterator, so no copy is needed.
  for (const entry of queue.values()) {
    settle(entry, { decision: 'dismissed', annotations: [], reason: 'cleared' })
  }
  for (const done of settled.values()) {
    clearTimeout(done.timer)
  }
  settled.clear()
}
