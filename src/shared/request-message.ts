// The HTTP message a request turns into, shared by the local sender, remote curl, cURL and .http export.
import { composeRequestUrl } from './request-url'
import type {
  HttpMethod,
  RequestBody,
  RequestFormField,
  RequestHeader,
  RequestQueryParam
} from './requests-types'

export type RequestMessageInput = {
  method: HttpMethod
  url: string
  headers: readonly RequestHeader[]
  queryParams: readonly RequestQueryParam[]
  body: RequestBody
}

export type RequestMessage = {
  method: HttpMethod
  url: string
  headers: [name: string, value: string][]
  /** Null for no body; GET and HEAD never carry one. */
  body: string | null
}

export function encodeRequestForm(fields: readonly RequestFormField[]): string {
  return new URLSearchParams(
    fields.filter((field) => field.enabled && field.name.length > 0).map((f) => [f.name, f.value])
  ).toString()
}

function bodyText(body: RequestBody): string | null {
  switch (body.kind) {
    case 'none':
      return null
    case 'json':
    case 'raw':
      return body.text
    case 'form':
      return encodeRequestForm(body.fields)
  }
}

export function defaultRequestContentType(body: RequestBody): string | null {
  switch (body.kind) {
    case 'none':
      return null
    case 'json':
      return 'application/json'
    case 'form':
      return 'application/x-www-form-urlencoded'
    case 'raw':
      return body.contentType.trim() || 'text/plain'
  }
}

export function methodAllowsBody(method: HttpMethod): boolean {
  return method !== 'GET' && method !== 'HEAD'
}

export function buildRequestMessage(input: RequestMessageInput): RequestMessage {
  const headers: [string, string][] = input.headers
    .filter((header) => header.enabled && header.name.trim().length > 0)
    .map((header) => [header.name.trim(), header.value])
  const body = methodAllowsBody(input.method) ? bodyText(input.body) : null
  const contentType = defaultRequestContentType(input.body)
  const hasContentType = headers.some(([name]) => name.toLowerCase() === 'content-type')
  if (body !== null && contentType && !hasContentType) {
    headers.push(['Content-Type', contentType])
  }
  return {
    method: input.method,
    url: composeRequestUrl(input.url.trim(), input.queryParams),
    headers,
    body
  }
}
