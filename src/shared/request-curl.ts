// Copy as cURL and Paste cURL for the Requests tab.
import type { RequestMessage } from './request-message'
import { splitShellWords } from './request-shell-words'
import { splitRequestUrl } from './request-url'
import {
  HTTP_METHODS,
  type HttpMethod,
  type RequestBody,
  type RequestFormField,
  type RequestHeader,
  type RequestQueryParam
} from './requests-types'

export function quotePosixArgument(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`
}

export function requestToCurl(message: RequestMessage): string {
  const parts = ['curl']
  if (message.method === 'HEAD') {
    parts.push('--head')
  } else if (message.method !== 'GET' || message.body !== null) {
    parts.push(`-X ${message.method}`)
  }
  parts.push(quotePosixArgument(message.url))
  for (const [name, value] of message.headers) {
    parts.push(`-H ${quotePosixArgument(`${name}: ${value}`)}`)
  }
  if (message.body !== null) {
    parts.push(`--data-raw ${quotePosixArgument(message.body)}`)
  }
  return parts.join(' \\\n  ')
}

export type ParsedCurlRequest = {
  method: HttpMethod
  url: string
  headers: RequestHeader[]
  queryParams: RequestQueryParam[]
  body: RequestBody
}

const VALUE_OPTIONS: Record<string, string> = {
  '-X': 'method',
  '--request': 'method',
  '-H': 'header',
  '--header': 'header',
  '-d': 'data',
  '--data': 'data',
  '--data-raw': 'data',
  '--data-binary': 'data',
  '--data-ascii': 'data',
  '--data-urlencode': 'urlencode',
  '-F': 'form',
  '--form': 'form',
  '--form-string': 'form',
  '-u': 'user',
  '--user': 'user',
  '-A': 'agent',
  '--user-agent': 'agent',
  '-b': 'cookie',
  '--cookie': 'cookie',
  '-e': 'referer',
  '--referer': 'referer',
  '--url': 'url'
}

// Options whose value is skipped; anything else starting with "-" is a flag.
const IGNORED_VALUE_OPTIONS = new Set(
  `-o --output -m --max-time --connect-timeout -x --proxy --cacert --cert --key -T --upload-file
  -w --write-out -c --cookie-jar -r --range --retry --resolve --interface -E -K --config
  --limit-rate -U --proxy-user --max-redirs`.split(/\s+/)
)
const ATTACHED_SHORT = new Set(['X', 'H', 'd', 'F', 'u', 'A', 'b', 'e'])

function utf8Base64(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}

function encodeDataUrlencode(value: string): string {
  const eq = value.indexOf('=')
  if (eq === -1) {
    return encodeURIComponent(value)
  }
  const name = value.slice(0, eq)
  const content = encodeURIComponent(value.slice(eq + 1))
  return name ? `${name}=${content}` : content
}

function decodeFormComponent(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    return value
  }
}

const URLENCODED = /^[^=&\s]+=[^&\s]*(&[^=&\s]+=[^&\s]*)*$/

function bodyFromData(text: string, contentType: string | null): RequestBody {
  const type = contentType?.toLowerCase() ?? ''
  const trimmed = text.trim()
  if (type.includes('json') || (!type && /^[[{]/.test(trimmed) && isJson(trimmed))) {
    return { kind: 'json', text }
  }
  if ((!type || type.includes('x-www-form-urlencoded')) && URLENCODED.test(trimmed)) {
    return {
      kind: 'form',
      fields: trimmed.split('&').map((pair) => {
        const eq = pair.indexOf('=')
        return {
          name: decodeFormComponent(pair.slice(0, eq)),
          value: decodeFormComponent(pair.slice(eq + 1)),
          enabled: true
        }
      })
    }
  }
  return { kind: 'raw', contentType: contentType ?? 'application/x-www-form-urlencoded', text }
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

function headerRow(raw: string): RequestHeader | null {
  const colon = raw.indexOf(':')
  if (colon <= 0) {
    // curl's "Name;" sends an empty header.
    const name = raw.endsWith(';') ? raw.slice(0, -1).trim() : ''
    return name ? { name, value: '', enabled: true } : null
  }
  return { name: raw.slice(0, colon).trim(), value: raw.slice(colon + 1).trim(), enabled: true }
}

type CurlScan = {
  method: string | null
  url: string | null
  head: boolean
  get: boolean
  headers: RequestHeader[]
  data: string[]
  form: RequestFormField[]
}

function applyOption(scan: CurlScan, kind: string, value: string): void {
  switch (kind) {
    case 'method':
      scan.method = value.toUpperCase()
      return
    case 'header': {
      const row = headerRow(value)
      if (row) {
        scan.headers.push(row)
      }
      return
    }
    case 'data':
      scan.data.push(value)
      return
    case 'urlencode':
      scan.data.push(encodeDataUrlencode(value))
      return
    case 'form': {
      const eq = value.indexOf('=')
      // File uploads (name=@path) have no place in a url-encoded form.
      if (eq > 0 && !value.slice(eq + 1).startsWith('@')) {
        scan.form.push({ name: value.slice(0, eq), value: value.slice(eq + 1), enabled: true })
      }
      return
    }
    case 'user':
      scan.headers.push({
        name: 'Authorization',
        value: `Basic ${utf8Base64(value)}`,
        enabled: true
      })
      return
    case 'agent':
      scan.headers.push({ name: 'User-Agent', value, enabled: true })
      return
    case 'cookie':
      if (value.includes('=')) {
        scan.headers.push({ name: 'Cookie', value, enabled: true })
      }
      return
    case 'referer':
      scan.headers.push({ name: 'Referer', value, enabled: true })
      return
    case 'url':
      scan.url ??= value
  }
}

function scanWords(words: readonly string[]): CurlScan {
  const scan: CurlScan = {
    method: null,
    url: null,
    head: false,
    get: false,
    headers: [],
    data: [],
    form: []
  }
  for (let i = 1; i < words.length; i += 1) {
    const word = words[i]
    const kind = VALUE_OPTIONS[word]
    if (kind) {
      applyOption(scan, kind, words[i + 1] ?? '')
      i += 1
    } else if (IGNORED_VALUE_OPTIONS.has(word)) {
      i += 1
    } else if (word === '-I' || word === '--head') {
      scan.head = true
    } else if (word === '-G' || word === '--get') {
      scan.get = true
    } else if (/^-[A-Za-z]./.test(word) && ATTACHED_SHORT.has(word[1])) {
      applyOption(scan, VALUE_OPTIONS[`-${word[1]}`], word.slice(2))
    } else if (!word.startsWith('-')) {
      scan.url ??= word
    }
  }
  return scan
}

function pickMethod(scan: CurlScan, hasBody: boolean): HttpMethod {
  const explicit = HTTP_METHODS.find((method) => method === scan.method)
  if (explicit) {
    return explicit
  }
  if (scan.head) {
    return 'HEAD'
  }
  return hasBody && !scan.get ? 'POST' : 'GET'
}

/** Null when the text is not a curl command with a URL. */
export function parseCurlCommand(command: string): ParsedCurlRequest | null {
  const words = splitShellWords(command.trim().replace(/^\$\s+/, ''))
  if (!/(^|[\\/])curl(\.exe)?$/i.test(words[0] ?? '')) {
    return null
  }
  const scan = scanWords(words)
  if (!scan.url) {
    return null
  }
  let url = /^[a-z][a-z0-9+.-]*:\/\//i.test(scan.url) ? scan.url : `http://${scan.url}`
  const dataText = scan.data.join('&')
  if (scan.get && dataText) {
    url += (url.includes('?') ? '&' : '?') + dataText
  }
  const hasBody = scan.form.length > 0 || (dataText.length > 0 && !scan.get)
  const contentTypeIndex = scan.headers.findIndex((h) => h.name.toLowerCase() === 'content-type')
  const contentType = contentTypeIndex === -1 ? null : scan.headers[contentTypeIndex].value
  let body: RequestBody = { kind: 'none' }
  if (scan.form.length > 0) {
    body = { kind: 'form', fields: scan.form }
  } else if (hasBody) {
    body = bodyFromData(dataText, contentType)
  }
  // The Body tab owns the content type unless it is something unusual for that body kind.
  const keepContentType = body.kind === 'json' && !/^application\/json\b/i.test(contentType ?? '')
  const headers =
    body.kind !== 'none' && contentTypeIndex !== -1 && !keepContentType
      ? scan.headers.filter((_, index) => index !== contentTypeIndex)
      : scan.headers
  const { base, params } = splitRequestUrl(url)
  return { method: pickMethod(scan, hasBody), url: base, headers, queryParams: params, body }
}
