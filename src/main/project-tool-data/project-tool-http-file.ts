// Writes an agent's request as a .http file (VS Code REST Client / JetBrains format) in its working folder.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path'
import type { RequestBody, RequestHeader } from '../../shared/requests-types'
import { ProjectToolAgentInputError, type AgentRequestDraft } from './project-tool-agent-input'

// Keeps {{variables}} readable instead of percent-encoding their braces.
function encode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%7B%7B/gi, '{{')
    .replace(/%7D%7D/gi, '}}')
}

function enabled(rows: readonly RequestHeader[]): RequestHeader[] {
  return rows.filter((row) => row.enabled && row.name)
}

function urlWithQuery(url: string, query: readonly RequestHeader[]): string {
  const pairs = enabled(query).map((row) => `${encode(row.name)}=${encode(row.value)}`)
  if (pairs.length === 0) {
    return url
  }
  return `${url}${url.includes('?') ? '&' : '?'}${pairs.join('&')}`
}

function bodyLines(body: RequestBody): { contentType: string | null; text: string | null } {
  switch (body.kind) {
    case 'none':
      return { contentType: null, text: null }
    case 'json':
      return { contentType: 'application/json', text: body.text }
    case 'form':
      return {
        contentType: 'application/x-www-form-urlencoded',
        text: enabled(body.fields)
          .map((field) => `${encode(field.name)}=${encode(field.value)}`)
          .join('&')
      }
    case 'raw':
      return { contentType: body.contentType, text: body.text }
  }
}

export function requestDraftToHttpFile(draft: AgentRequestDraft): string {
  const headers = enabled(draft.headers)
  const body = bodyLines(draft.body)
  const hasContentType = headers.some((row) => row.name.toLowerCase() === 'content-type')
  const lines = [
    `### ${draft.name.replace(/\r?\n/g, ' ')}`,
    `${draft.method} ${urlWithQuery(draft.url, draft.queryParams)}`,
    ...headers.map((row) => `${row.name}: ${row.value}`),
    ...(body.contentType && !hasContentType ? [`Content-Type: ${body.contentType}`] : [])
  ]
  if (body.text !== null) {
    lines.push('', body.text)
  }
  return `${lines.join('\n')}\n`
}

/** An absolute path for the file, which must stay inside cwd and end in .http or .rest. */
export function resolveHttpFilePath(cwd: string, requested: string): string {
  const trimmed = requested.trim()
  if (!trimmed) {
    throw new ProjectToolAgentInputError("'save_http_file' is empty.")
  }
  const target = resolve(cwd, trimmed)
  const inside = relative(resolve(cwd), target)
  if (!inside || inside.startsWith('..') || isAbsolute(inside)) {
    throw new ProjectToolAgentInputError(
      "'save_http_file' must be a path inside your working directory."
    )
  }
  if (!['.http', '.rest'].includes(extname(target).toLowerCase())) {
    throw new ProjectToolAgentInputError("'save_http_file' must end in .http or .rest.")
  }
  return target
}

export function writeHttpFile(cwd: string, requested: string, draft: AgentRequestDraft): string {
  const target = resolveHttpFilePath(cwd, requested)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, requestDraftToHttpFile(draft), 'utf-8')
  return target
}
