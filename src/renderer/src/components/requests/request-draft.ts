// The editable request behind a Requests tab, and how it maps to a saved record.
import type {
  HttpMethod,
  RequestBody,
  RequestCapture,
  RequestHeader,
  RequestQueryParam,
  SavedRequest
} from '../../../../shared/requests-types'
import { composeRequestUrl, splitRequestUrl } from '../../../../shared/request-url'

export type RequestDraft = {
  name: string
  method: HttpMethod
  /** The URL bar text, query included. */
  urlText: string
  /** Every Params row; enabled rows mirror the query in urlText. */
  queryParams: RequestQueryParam[]
  headers: RequestHeader[]
  body: RequestBody
  captures: RequestCapture[]
}

export type RequestParts = {
  method: HttpMethod
  url: string
  headers: RequestHeader[]
  queryParams: RequestQueryParam[]
  body: RequestBody
}

export function newRequestDraft(): RequestDraft {
  return {
    name: '',
    method: 'GET',
    urlText: '',
    queryParams: [],
    headers: [],
    body: { kind: 'none' },
    captures: []
  }
}

export function draftFromSaved(saved: SavedRequest): RequestDraft {
  // A saved url may carry its own query (agents write full URLs); show it all in the bar.
  const { base, params } = splitRequestUrl(saved.url)
  const queryParams = [...params, ...saved.queryParams]
  return {
    name: saved.name,
    method: saved.method,
    urlText: composeRequestUrl(base, queryParams),
    queryParams,
    headers: saved.headers,
    body: saved.body,
    captures: saved.captures ?? []
  }
}

/** What gets sent or saved: the base URL plus every Params row. */
export function draftParts(draft: RequestDraft): RequestParts {
  return {
    method: draft.method,
    url: splitRequestUrl(draft.urlText.trim()).base,
    headers: draft.headers,
    queryParams: draft.queryParams,
    body: draft.body
  }
}

/** Falls back to "GET /path" when the request has no name yet. */
export function requestDisplayName(
  draft: Pick<RequestDraft, 'name' | 'method' | 'urlText'>
): string {
  if (draft.name.trim()) {
    return draft.name.trim()
  }
  const url = draft.urlText.trim()
  if (!url) {
    return ''
  }
  const withoutQuery = url.split('?')[0]
  const path = withoutQuery.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, '') || withoutQuery
  return `${draft.method} ${path}`.slice(0, 80)
}

export function savedRequestInput(
  draft: RequestDraft,
  projectId: string,
  existing: SavedRequest | null,
  now: number
): Omit<SavedRequest, 'id'> & { id?: string } {
  return {
    ...(existing ? { id: existing.id } : {}),
    projectId,
    name: requestDisplayName(draft) || 'Untitled request',
    ...draftParts(draft),
    ...(existing?.folder ? { folder: existing.folder } : {}),
    ...(existing?.order === undefined ? {} : { order: existing.order }),
    ...(draft.captures.length > 0 ? { captures: draft.captures } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  }
}

/** True when the draft differs from what is saved (or there is nothing saved yet and it has content). */
export function isDraftDirty(draft: RequestDraft, saved: SavedRequest | null): boolean {
  if (!saved) {
    return draft.urlText.trim().length > 0
  }
  const parts = draftParts(draft)
  const savedDraft = draftParts(draftFromSaved(saved))
  return (
    draft.name.trim() !== saved.name ||
    JSON.stringify(parts) !== JSON.stringify(savedDraft) ||
    JSON.stringify(draft.captures) !== JSON.stringify(saved.captures ?? [])
  )
}

export function withUrlText(draft: RequestDraft, urlText: string): RequestDraft {
  const parsed = splitRequestUrl(urlText).params
  return {
    ...draft,
    urlText,
    queryParams: [...parsed, ...draft.queryParams.filter((param) => !param.enabled)]
  }
}

export function withQueryParams(
  draft: RequestDraft,
  queryParams: RequestQueryParam[]
): RequestDraft {
  return {
    ...draft,
    queryParams,
    urlText: composeRequestUrl(splitRequestUrl(draft.urlText).base, queryParams)
  }
}

export function draftFromParts(parts: RequestParts, name = ''): RequestDraft {
  return {
    name,
    method: parts.method,
    urlText: composeRequestUrl(parts.url, parts.queryParams),
    queryParams: parts.queryParams,
    headers: parts.headers,
    body: parts.body,
    captures: []
  }
}
