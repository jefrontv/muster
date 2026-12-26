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

export type RequestCaptureSource = 'json' | 'xml' | 'header' | 'regex'

export const REQUEST_CAPTURE_SOURCES: readonly RequestCaptureSource[] = [
  'json',
  'xml',
  'header',
  'regex'
]

/** Copies a value out of a response into the active environment after each send. */
export type RequestCapture = {
  variable: string
  source: RequestCaptureSource
  /** Dot path (json), element path (xml), header name, or a regex whose first group is kept. */
  path: string
  enabled: boolean
}

export type SavedRequest = {
  id: string
  projectId: string
  name: string
  method: HttpMethod
  url: string
  headers: RequestHeader[]
  queryParams: RequestQueryParam[]
  body: RequestBody
  /** Slash-separated folder path, e.g. "Red61/Events"; empty or missing means top level. */
  folder?: string
  /** Position among its siblings; lower first, then by name. */
  order?: number
  captures?: RequestCapture[]
  createdAt: number
  updatedAt: number
}

/** A folder of saved requests; kept as a record so empty folders and folder order survive. */
export type RequestFolder = {
  id: string
  projectId: string
  path: string
  order: number
}

export type RequestEnvironment = {
  id: string
  projectId: string
  name: string
  /** Values substituted for `{{name}}` in the URL, headers and body. */
  variables: Record<string, string>
  /** Variables whose values are masked in the UI, kept out of history and encrypted on disk. */
  secretNames?: string[]
  /** Set on read, never stored: secrets the keychain would not decrypt. Their value reads as ''. */
  unreadableSecrets?: string[]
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
