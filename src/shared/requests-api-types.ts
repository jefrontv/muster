// Renderer API for sending requests from the main process (or the SSH host of the workspace).
import type {
  HttpMethod,
  RequestBody,
  RequestHeader,
  RequestQueryParam,
  RequestSendResult
} from './requests-types'

export const REQUESTS_IPC = {
  send: 'requests:send',
  cancel: 'requests:cancel'
} as const

/** A request with environment variables already substituted. */
export type RequestSendInput = {
  /** Caller-chosen id so the send can be cancelled. */
  sendId: string
  /** Picks the host: an SSH workspace sends from its remote host. */
  worktreeId: string | null
  /** Where the history entry is written; null skips history. */
  projectId: string | null
  /** The saved request this came from, recorded in history. */
  requestId: string | null
  method: HttpMethod
  url: string
  headers: RequestHeader[]
  queryParams: RequestQueryParam[]
  body: RequestBody
  timeoutMs?: number
  /** URL to record in history when it differs from the sent one (secret values left as placeholders). */
  historyUrl?: string
}

export type RequestsApi = {
  send: (input: RequestSendInput) => Promise<RequestSendResult>
  cancel: (sendId: string) => Promise<void>
}
