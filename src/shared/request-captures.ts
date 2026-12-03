// Pulls values out of a response for the next request: JSON paths, XML element paths, headers or a regex.
import type { RequestCapture, RequestHeader } from './requests-types'

export type CaptureResponse = { headers: readonly RequestHeader[]; text: string }

export type CaptureOutcome =
  | { variable: string; value: string }
  | { variable: string; error: string }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const point =
        code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1))
      return Number.isFinite(point) ? String.fromCodePoint(point) : whole
    }
    return ENTITIES[code.toLowerCase()] ?? whole
  })
}

/** `data.items[0].id` or `data.items.0.id`; a leading `$.` is allowed. */
export function readJsonPath(root: unknown, path: string): unknown {
  const segments = path
    .trim()
    .replace(/^\$\.?/, '')
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)
  let node = root
  for (const segment of segments) {
    if (node === null || typeof node !== 'object') {
      return undefined
    }
    node = (node as Record<string, unknown>)[segment]
  }
  return node
}

/** First element whose local-name path ends with `path` (e.g. `value/id`); namespace prefixes are ignored. */
export function readXmlPath(xml: string, path: string): string | undefined {
  const wanted = path
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map((segment) => segment.replace(/^[^:]*:/, ''))
  if (wanted.length === 0) {
    return undefined
  }
  const tag = /<(\/?)([A-Za-z_][\w.:-]*)[^>]*?(\/?)>|<!\[CDATA\[|<!--|<\?/g
  const stack: string[] = []
  let start = -1
  let depth = -1
  for (let match = tag.exec(xml); match; match = tag.exec(xml)) {
    if (match[0] === '<![CDATA[' || match[0] === '<!--' || match[0] === '<?') {
      const end = xml.indexOf(
        match[0] === '<![CDATA[' ? ']]>' : match[0] === '<!--' ? '-->' : '?>',
        tag.lastIndex
      )
      tag.lastIndex = end < 0 ? xml.length : end + 3
      continue
    }
    const name = match[2].replace(/^[^:]*:/, '')
    if (match[1]) {
      if (start >= 0 && stack.length === depth) {
        const inner = xml.slice(start, match.index)
        const text = inner.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
        return decodeXmlEntities(text).trim()
      }
      stack.pop()
      continue
    }
    if (match[3]) {
      if (start < 0 && endsWith([...stack, name], wanted)) {
        return ''
      }
      continue
    }
    stack.push(name)
    if (start < 0 && endsWith(stack, wanted)) {
      start = tag.lastIndex
      depth = stack.length
    }
  }
  return undefined
}

function endsWith(stack: readonly string[], wanted: readonly string[]): boolean {
  if (wanted.length > stack.length) {
    return false
  }
  const offset = stack.length - wanted.length
  return wanted.every((segment, index) => stack[offset + index] === segment)
}

function asText(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function captureOne(capture: RequestCapture, response: CaptureResponse): string | undefined {
  switch (capture.source) {
    case 'header': {
      const name = capture.path.trim().toLowerCase()
      return response.headers.find((header) => header.name.toLowerCase() === name)?.value
    }
    case 'json':
      return asText(readJsonPath(JSON.parse(response.text), capture.path))
    case 'xml':
      return readXmlPath(response.text, capture.path)
    case 'regex': {
      const match = new RegExp(capture.path).exec(response.text)
      return match ? (match[1] ?? match[0]) : undefined
    }
  }
}

export function evaluateCaptures(
  captures: readonly RequestCapture[] | undefined,
  response: CaptureResponse
): CaptureOutcome[] {
  return (captures ?? [])
    .filter((capture) => capture.enabled && capture.variable.trim() && capture.path.trim())
    .map((capture) => {
      const variable = capture.variable.trim()
      try {
        const value = captureOne(capture, response)
        return value === undefined ? { variable, error: 'No match' } : { variable, value }
      } catch (error) {
        return { variable, error: error instanceof Error ? error.message : String(error) }
      }
    })
}

/** The environment's variables with every successful capture written in. */
export function applyCapturedValues(
  variables: Readonly<Record<string, string>>,
  outcomes: readonly CaptureOutcome[]
): Record<string, string> | null {
  const next = { ...variables }
  let changed = false
  for (const outcome of outcomes) {
    if ('value' in outcome && next[outcome.variable] !== outcome.value) {
      next[outcome.variable] = outcome.value
      changed = true
    }
  }
  return changed ? next : null
}
