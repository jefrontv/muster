// IPC for `annotate_plan`: push every open plan to every window, take placement and verdicts back.
//
// Mirrors the chat-connector confirm wiring, because the shape is the same — main is blocked on a
// promise until a renderer answers, correlated by requestId.

import { BrowserWindow, ipcMain } from 'electron'
import { getCanonicalUserDataPath } from '../persistence'
import { savePlanAttachment } from '../sites/plan-annotation-attachments'
import { authorizePlanImages } from '../sites/plan-review-image-access'
import { notifyWhenUnfocused } from './muster-window-attention'
import { parsePlanAnnotationPlacementReport } from '../sites/plan-annotation-placement-report'
import {
  isPlanAnnotationOnScreen,
  listPendingPlanAnnotations,
  reportPlanAnnotationPlacement,
  respondPlanAnnotation,
  savePlanAnnotationToPages,
  setPlanAnnotationResolvedSender,
  setPlanAnnotationSender
} from '../sites/plan-annotation-requests'
import type {
  PlanAnnotationRequest,
  PlanAnnotationResult,
  PlanReviewPageRef
} from '../../shared/plan-annotation-types'

export const PLAN_ANNOTATION_REQUEST_CHANNEL = 'planAnnotation:request'
export const PLAN_ANNOTATION_RESOLVED_CHANNEL = 'planAnnotation:resolved'
export const PLAN_ANNOTATION_REVEAL_CHANNEL = 'planAnnotation:reveal'

const OFF_SCREEN_GRACE_MS = 1_500
/** Long enough for a booting window to report, short enough to still feel like an arrival. */
const UNREPORTED_ANNOUNCE_MS = 5_000

/** Reviews already announced by an OS notification, so a window's report does not repeat it. */
const notified = new Set<string>()
/** Reviews some window has reported on, placed or held. */
const reported = new Set<string>()
const unreportedTimers = new Map<string, ReturnType<typeof setTimeout>>()

function sendToWindows(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(channel, payload)
    }
  }
}

function announce(request: PlanAnnotationRequest, evenWhenFocused: boolean): void {
  if (notified.has(request.requestId)) {
    return
  }
  // notifyWhenUnfocused may decline; only a shown banner counts as announced.
  if (!evenWhenFocused && BrowserWindow.getFocusedWindow()) {
    return
  }
  notified.add(request.requestId)
  notifyWhenUnfocused(
    {
      title: 'A plan is waiting for your review',
      body: `${request.agent ?? 'An agent'}: ${request.title}`
    },
    {
      evenWhenFocused,
      onClick: () => sendToWindows(PLAN_ANNOTATION_REVEAL_CHANNEL, request.requestId)
    }
  )
}

/** No report means no window could place it yet (still booting), so nobody has been told. */
function announceIfUnreported(request: PlanAnnotationRequest): void {
  const id = request.requestId
  if (reported.has(id) || unreportedTimers.has(id)) {
    return
  }
  const timer = setTimeout(() => {
    unreportedTimers.delete(id)
    if (!reported.has(id) && isPlanAnnotationOnScreen(id) !== null) {
      announce(request, false)
    }
  }, UNREPORTED_ANNOUNCE_MS)
  timer.unref?.()
  unreportedTimers.set(id, timer)
}

// No announcement here: every review is sent, including ones a window will hold behind another.
function broadcast(request: PlanAnnotationRequest): void {
  authorizePlanImages(request)
  sendToWindows(PLAN_ANNOTATION_REQUEST_CHANNEL, request)
  announceIfUnreported(request)
}

function readResult(value: unknown): PlanAnnotationResult {
  const raw = (value ?? {}) as Partial<PlanAnnotationResult>
  const decision = raw.decision
  if (
    decision !== 'annotated' &&
    decision !== 'approved' &&
    decision !== 'approved_with_notes' &&
    decision !== 'dismissed'
  ) {
    throw new Error('planAnnotation: unknown decision')
  }
  return {
    decision,
    annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
    ...(raw.edits ? { edits: raw.edits } : {}),
    ...(raw.reason ? { reason: raw.reason } : {})
  }
}

export function registerPlanAnnotationHandlers(): void {
  ipcMain.removeHandler('planAnnotation:respond')
  ipcMain.removeHandler('planAnnotation:listPending')
  ipcMain.removeHandler('planAnnotation:saveAttachment')
  ipcMain.removeHandler('planAnnotation:saveToPages')
  ipcMain.removeHandler('planAnnotation:shown')

  ipcMain.handle(
    'planAnnotation:respond',
    (_event, args: { requestId?: unknown; result?: unknown }): boolean => {
      if (typeof args?.requestId !== 'string' || args.requestId === '') {
        throw new Error('planAnnotation: requestId must be a non-empty string')
      }
      return respondPlanAnnotation(args.requestId, readResult(args.result))
    }
  )

  // Returns the page, or null when Pages is off or no project holds the agent's folder.
  ipcMain.handle(
    'planAnnotation:saveToPages',
    (_event, args: { requestId?: unknown; folder?: unknown }): PlanReviewPageRef | null => {
      if (typeof args?.requestId !== 'string' || args.requestId === '') {
        throw new Error('planAnnotation: requestId must be a non-empty string')
      }
      const folder = typeof args.folder === 'string' && args.folder.trim() ? args.folder : null
      return savePlanAnnotationToPages(args.requestId, folder)
    }
  )

  // Why: a window that opens after a review is already queued would otherwise never see it, and
  // the agent would wait out the full timeout for a modal that was never shown.
  ipcMain.handle('planAnnotation:listPending', (): PlanAnnotationRequest[] => {
    const pending = listPendingPlanAnnotations()
    pending.forEach(authorizePlanImages)
    return pending
  })

  // A window placed or held the review; placed off screen (another project, Bots view) notifies.
  ipcMain.handle('planAnnotation:shown', (_event, args: unknown): void => {
    const report = parsePlanAnnotationPlacementReport(args)
    const request = report ? reportPlanAnnotationPlacement(report) : null
    if (!report || !request) {
      return
    }
    reported.add(request.requestId)
    // Held reviews wait to be announced until they reach their lane's front.
    if (report.placement !== 'held' && !report.onScreen) {
      // Another window may still report it on screen; only announce if none does.
      setTimeout(() => {
        if (isPlanAnnotationOnScreen(request.requestId) === false) {
          announce(request, true)
        }
      }, OFF_SCREEN_GRACE_MS)
    }
  })

  ipcMain.handle(
    'planAnnotation:saveAttachment',
    (_event, args: { name?: unknown; dataBase64?: unknown }): Promise<string> => {
      if (typeof args?.name !== 'string' || typeof args.dataBase64 !== 'string') {
        throw new Error('planAnnotation: attachment needs a name and base64 data')
      }
      return savePlanAttachment({
        userDataPath: getCanonicalUserDataPath(),
        name: args.name,
        dataBase64: args.dataBase64
      })
    }
  )

  setPlanAnnotationSender(broadcast)
  setPlanAnnotationResolvedSender((requestId) => {
    notified.delete(requestId)
    reported.delete(requestId)
    clearTimeout(unreportedTimers.get(requestId))
    unreportedTimers.delete(requestId)
    sendToWindows(PLAN_ANNOTATION_RESOLVED_CHANNEL, requestId)
  })
}
