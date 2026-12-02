// Sends a request from this computer through the main process, so CORS never applies.
import type { RequestMessage } from '../../shared/request-message'
import type { RequestHeader, RequestSendResult } from '../../shared/requests-types'
import {
  createBodyAccumulator,
  decodeResponseBody,
  REQUEST_DISPLAY_BODY_BYTES
} from './request-response-body'
import { requestsSessionFetch } from './requests-session'

// Past this the download stops; the size shown is what arrived.
const MAX_READ_BYTES = 200 * 1024 * 1024

export function requestErrorResult(error: string, durationMs: number): RequestSendResult {
  return {
    status: 0,
    statusText: '',
    durationMs,
    sizeBytes: 0,
    headers: [],
    body: { text: '', truncated: false },
    error
  }
}

/** undici hides the useful part ("ECONNREFUSED 127.0.0.1:3000") in error.cause. */
export function describeFetchError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error)
  }
  const cause = (error as Error & { cause?: unknown }).cause
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: string }).code
    return code && !cause.message.includes(code) ? `${code}: ${cause.message}` : cause.message
  }
  return error.message
}

export function validateRequestUrl(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url.trim() ? `Not a valid URL: ${url}` : 'Enter a URL.'
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    ? null
    : 'Only http and https URLs can be sent.'
}

export async function sendLocalRequest(
  message: RequestMessage,
  options: { signal: AbortSignal; bodyLimit?: number; fetchImpl?: typeof fetch }
): Promise<RequestSendResult> {
  const started = performance.now()
  const elapsed = (): number => Math.round(performance.now() - started)
  const invalid = validateRequestUrl(message.url)
  if (invalid) {
    return requestErrorResult(invalid, 0)
  }
  const doFetch = options.fetchImpl ?? requestsSessionFetch
  const response = await doFetch(message.url, {
    method: message.method,
    headers: message.headers,
    body: message.body ?? undefined,
    redirect: 'follow',
    signal: options.signal
  })
  const accumulator = createBodyAccumulator(options.bodyLimit ?? REQUEST_DISPLAY_BODY_BYTES)
  if (response.body) {
    const reader = response.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      accumulator.push(value)
      if (accumulator.total >= MAX_READ_BYTES) {
        await reader.cancel()
        break
      }
    }
  }
  const headers: RequestHeader[] = []
  response.headers.forEach((value, name) => headers.push({ name, value, enabled: true }))
  return {
    status: response.status,
    statusText: response.statusText,
    durationMs: elapsed(),
    sizeBytes: accumulator.total,
    headers,
    body: {
      text: decodeResponseBody(accumulator.bytes(), response.headers.get('content-type')),
      truncated: accumulator.truncated
    }
  }
}
