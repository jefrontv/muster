// Sends requests (locally or on the SSH host), tracks cancellation by sendId and records history.
import type { RequestSendInput } from '../../shared/requests-api-types'
import { buildRequestMessage, type RequestMessage } from '../../shared/request-message'
import type { RequestHistoryEntry, RequestSendResult } from '../../shared/requests-types'
import { describeFetchError, requestErrorResult } from './local-request-sender'

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000
const MIN_TIMEOUT_MS = 1000
const MAX_TIMEOUT_MS = 10 * 60_000

type SendOptions = { signal: AbortSignal; timeoutMs: number }

export type RequestsServiceDeps = {
  resolveConnectionId: (worktreeId: string | null) => string | null
  sendLocal: (message: RequestMessage, options: SendOptions) => Promise<RequestSendResult>
  sendRemote: (
    connectionId: string,
    message: RequestMessage,
    options: SendOptions
  ) => Promise<RequestSendResult>
  recordHistory: (projectId: string, entry: Omit<RequestHistoryEntry, 'id'>) => void
  now?: () => number
}

class RequestStopped extends Error {
  constructor(readonly why: 'timeout' | 'cancelled') {
    super(why)
  }
}

export function clampRequestTimeout(timeoutMs: number | undefined): number {
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs)) {
    return DEFAULT_REQUEST_TIMEOUT_MS
  }
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(timeoutMs)))
}

export function createRequestsService(deps: RequestsServiceDeps) {
  const inFlight = new Map<string, AbortController>()
  const now = deps.now ?? Date.now

  async function run(input: RequestSendInput, controller: AbortController, timeoutMs: number) {
    const message = buildRequestMessage(input)
    const connectionId = deps.resolveConnectionId(input.worktreeId)
    const options = { signal: controller.signal, timeoutMs }
    return connectionId
      ? await deps.sendRemote(connectionId, message, options)
      : await deps.sendLocal(message, options)
  }

  async function send(input: RequestSendInput): Promise<RequestSendResult> {
    const timeoutMs = clampRequestTimeout(input.timeoutMs)
    const controller = new AbortController()
    inFlight.get(input.sendId)?.abort(new RequestStopped('cancelled'))
    inFlight.set(input.sendId, controller)
    const timer = setTimeout(() => controller.abort(new RequestStopped('timeout')), timeoutMs)
    const started = now()
    let result: RequestSendResult
    try {
      result = await run(input, controller, timeoutMs)
    } catch (error) {
      const reason = controller.signal.reason
      const message =
        reason instanceof RequestStopped
          ? reason.why === 'timeout'
            ? `Timed out after ${Math.round(timeoutMs / 1000)}s.`
            : 'Cancelled.'
          : describeFetchError(error)
      result = requestErrorResult(message, now() - started)
    } finally {
      clearTimeout(timer)
      if (inFlight.get(input.sendId) === controller) {
        inFlight.delete(input.sendId)
      }
    }
    if (input.projectId) {
      try {
        deps.recordHistory(input.projectId, {
          projectId: input.projectId,
          requestId: input.requestId,
          method: input.method,
          url: input.historyUrl ?? buildRequestMessage(input).url,
          status: result.error ? null : result.status,
          durationMs: result.durationMs,
          ...(result.error ? { error: result.error } : {}),
          sentAt: started
        })
      } catch {
        // History is a convenience; a full or unreadable store must not fail the send.
      }
    }
    return result
  }

  function cancel(sendId: string): void {
    inFlight.get(sendId)?.abort(new RequestStopped('cancelled'))
  }

  return { send, cancel }
}

export type RequestsService = ReturnType<typeof createRequestsService>
