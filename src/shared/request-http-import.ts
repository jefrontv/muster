// Reads .http / .rest files (VS Code REST Client and JetBrains format) into saved requests.
import { normalizeRequestFolder } from './request-folders'
import { defaultRequestContentType } from './request-message'
import { splitRequestUrl } from './request-url'
import {
  HTTP_METHODS,
  type HttpMethod,
  type RequestBody,
  type RequestHeader,
  type SavedRequest
} from './requests-types'

export type ParsedHttpRequest = Pick<
  SavedRequest,
  'name' | 'method' | 'url' | 'headers' | 'queryParams' | 'body'
>

export type ParsedHttpFile = {
  requests: ParsedHttpRequest[]
  /** File variables (`@host = example.com`). */
  variables: Record<string, string>
  /** Blocks without a request line this reader understands. */
  skipped: number
}

const REQUEST_LINE = /^([A-Z]+)\s+(\S.*?)(?:\s+HTTP\/[\d.]+)?\s*$/
const BARE_URL = /^(https?:\/\/|\{\{)\S*$/i
const FILE_VARIABLE = /^@([A-Za-z0-9_.-]+)\s*=\s*(.*)$/
const NAME_COMMENT = /^(?:#|\/\/)\s*@name\s+(.+)$/
const COMMENT = /^(?:#|\/\/)/

function bodyFor(text: string, contentType: string | null): RequestBody {
  if (!text) {
    return { kind: 'none' }
  }
  const media = (contentType ?? '').split(';')[0].trim().toLowerCase()
  if (media === 'application/json' || (!media && /^[[{]/.test(text))) {
    return { kind: 'json', text }
  }
  if (media === 'application/x-www-form-urlencoded') {
    return {
      kind: 'form',
      fields: [...new URLSearchParams(text)].map(([name, value]) => ({
        name,
        value,
        enabled: true
      }))
    }
  }
  return { kind: 'raw', contentType: contentType ?? 'text/plain', text }
}

function parseBlock(lines: string[], heading: string): ParsedHttpRequest | null {
  let name = heading
  let index = 0
  for (; index < lines.length; index++) {
    const line = lines[index].trim()
    const named = NAME_COMMENT.exec(line)
    if (named) {
      name = named[1].trim()
    } else if (line && !COMMENT.test(line)) {
      break
    }
  }
  const requestLine = (lines[index] ?? '').trim()
  const match = REQUEST_LINE.exec(requestLine)
  let method: HttpMethod = 'GET'
  let url = ''
  if (match && (HTTP_METHODS as readonly string[]).includes(match[1])) {
    method = match[1] as HttpMethod
    url = match[2]
  } else if (BARE_URL.test(requestLine)) {
    url = requestLine
  } else {
    return null
  }
  index++
  // REST Client lets the query continue on lines starting with ? or &.
  while (index < lines.length && /^\s*[?&]/.test(lines[index])) {
    url += lines[index].trim()
    index++
  }
  const headers: RequestHeader[] = []
  for (; index < lines.length && lines[index].trim(); index++) {
    const line = lines[index].trim()
    if (COMMENT.test(line)) {
      continue
    }
    const colon = line.indexOf(':')
    if (colon > 0) {
      headers.push({
        name: line.slice(0, colon).trim(),
        value: line.slice(colon + 1).trim(),
        enabled: true
      })
    }
  }
  const bodyText = lines
    .slice(index + 1)
    .join('\n')
    .replace(/\s+$/, '')
  const contentTypeRow = headers.find((row) => row.name.toLowerCase() === 'content-type')
  const body = bodyFor(bodyText, contentTypeRow?.value ?? null)
  // Drop a Content-Type header the body would add anyway, so the request has one source for it.
  const keptHeaders =
    contentTypeRow &&
    body.kind !== 'raw' &&
    defaultRequestContentType(body) === contentTypeRow.value.split(';')[0].trim()
      ? headers.filter((row) => row !== contentTypeRow)
      : headers
  const { base, params } = splitRequestUrl(url)
  const path = base.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, '') || base
  return {
    name: (name || `${method} ${path}`).slice(0, 200),
    method,
    url: base,
    headers: keptHeaders,
    queryParams: params,
    body
  }
}

export function parseHttpFile(text: string): ParsedHttpFile {
  const variables: Record<string, string> = {}
  const requests: ParsedHttpRequest[] = []
  let skipped = 0
  let heading = ''
  let block: string[] = []
  const flush = (): void => {
    const content = block.filter((line) => {
      const variable = FILE_VARIABLE.exec(line.trim())
      if (variable) {
        variables[variable[1]] = variable[2].trim()
        return false
      }
      return true
    })
    if (content.some((line) => line.trim() && !COMMENT.test(line.trim()))) {
      const parsed = parseBlock(content, heading)
      if (parsed) {
        requests.push(parsed)
      } else {
        skipped++
      }
    }
    block = []
  }
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.startsWith('###')) {
      flush()
      heading = line.slice(3).trim()
      continue
    }
    block.push(line)
  }
  flush()
  return { requests, variables, skipped }
}

/** Records to save for an import: a request with the same name in the same folder is updated in place. */
export function planHttpImport(
  parsed: readonly ParsedHttpRequest[],
  existing: readonly SavedRequest[],
  options: { projectId: string; folder: string; now: number }
): (Omit<SavedRequest, 'id'> & { id?: string })[] {
  const folder = normalizeRequestFolder(options.folder)
  const inFolder = existing.filter((request) => normalizeRequestFolder(request.folder) === folder)
  const lastOrder = Math.max(-1, ...inFolder.map((request) => request.order ?? -1))
  return parsed.map((request, index) => {
    const match = inFolder.find((saved) => saved.name === request.name)
    return {
      ...(match ? { id: match.id, createdAt: match.createdAt, order: match.order } : {}),
      ...request,
      projectId: options.projectId,
      ...(folder ? { folder } : {}),
      ...(match?.captures ? { captures: match.captures } : {}),
      order: match?.order ?? lastOrder + 1 + index,
      createdAt: match?.createdAt ?? options.now,
      updatedAt: options.now
    }
  })
}
