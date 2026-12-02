// Saved HTTP requests, environments and send results for the Requests tab.

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'

export const HTTP_METHODS: readonly HttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS'
]

export type RequestHeader = {
  name: string
  value: string
  enabled: boolean
}

/** Query parameters share the header shape so rows can be toggled off without deleting them. */
export type RequestQueryParam = RequestHeader

export type RequestFormField = {
  name: string
  value: string
  enabled: boolean
}

export type RequestBody =
  | { kind: 'none' }
  | { kind: 'json'; text: string }
  | { kind: 'form'; fields: RequestFormField[] }
  | { kind: 'raw'; contentType: string; text: string }

export type SavedRequest = {
  id: string
  projectId: string
  name: string
  method: HttpMethod
  url: string
  headers: RequestHeader[]
  queryParams: RequestQueryParam[]
  body: RequestBody
  createdAt: number
  updatedAt: number
}

export type RequestEnvironment = {
  id: string
  projectId: string
  name: string
  /** Values substituted for `{{name}}` in the URL, headers and body. */
  variables: Record<string, string>
  /** Variables whose values are masked in the UI, kept out of history and encrypted on disk. */
  secretNames?: string[]
}

export type RequestSendResult = {
  status: number
  statusText: string
  durationMs: number
  sizeBytes: number
  headers: RequestHeader[]
  body: {
    text: string
    /** True when the body was cut to the display limit. */
    truncated: boolean
    /** A whole image response, for the tab to preview. */
    image?: { mimeType: string; base64: string }
  }
  /** Set when the request never got a response (DNS, refused, timeout). */
  error?: string
}

/** One sent request, kept so the sidebar can list recent history. */
export type RequestHistoryEntry = {
  id: string
  projectId: string
  /** The saved request it was sent from, if any. */
  requestId: string | null
  method: HttpMethod
  url: string
  status: number | null
  durationMs: number
  error?: string
  sentAt: number
}
